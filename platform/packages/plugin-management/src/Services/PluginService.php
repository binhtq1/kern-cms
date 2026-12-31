<?php

namespace Kern\PluginManagement\Services;

use Composer\Autoload\ClassLoader;
use Exception;
use Illuminate\Contracts\Foundation\Application;
use Illuminate\Filesystem\Filesystem;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Kern\Base\Facades\BaseHelper;
use Kern\Base\Services\ClearCacheService;
use Kern\Base\Supports\Helper;
use Kern\PluginManagement\Events\ActivatedPluginEvent;
use Kern\PluginManagement\Events\DeactivatedPlugin;
use Kern\PluginManagement\Events\RemovedPlugin;
use Kern\PluginManagement\PluginManifest;
use Kern\Setting\Facades\Setting;
use Throwable;

class PluginService
{
    public function __construct(
        protected Application $app,
        protected Filesystem $files,
        protected PluginManifest $pluginManifest
    ) {}

    public function activate(string $plugin): array
    {
        $validate = $this->validate($plugin);

        if ($validate['error']) {
            return $validate;
        }

        $content = $this->getPluginInfo($plugin);

        if (empty($content)) {
            return [
                'error' => true,
                'message' => trans('packages/plugin-management::plugin.invalid_json'),
            ];
        }

        $pluginName = Arr::get($content, 'name') ?? Str::studly($plugin);

        $minimumCoreVersion = Arr::get($content, 'minimum_core_version');
        $coreVersion = get_core_version();

        if ($minimumCoreVersion && (version_compare($coreVersion, $minimumCoreVersion, '<'))) {
            return [
                'error' => true,
                'message' => trans('packages/plugin-management::plugin.minimum_core_version_not_met', [
                    'plugin' => $pluginName,
                    'minimum_core_version' => $minimumCoreVersion,
                    'current_core_version' => $coreVersion,
                ]),
            ];
        }

        if (! Arr::get($content, 'ready', 1)) {
            return [
                'error' => true,
                'message' => trans(
                    'packages/plugin-management::plugin.plugin_is_not_ready',
                    ['name' => $pluginName]
                ),
            ];
        }

        $this->clearCache();

        $activatedPlugins = get_active_plugins();
        if (! in_array($plugin, $activatedPlugins, true)) {
            $requiredPlugins = $this->getDependencies($plugin);

            if ($missingPlugins = array_diff($requiredPlugins, $activatedPlugins)) {
                return [
                    'error' => true,
                    'message' => trans(
                        'packages/plugin-management::plugin.missing_required_plugins',
                        ['plugins' => implode(',', $missingPlugins)]
                    ),
                ];
            }

            if (! class_exists($content['provider'])) {
                $loader = new ClassLoader;
                $loader->setPsr4($content['namespace'], plugin_path($plugin.'/src'));
                $loader->register(true);

            }

            $this->app->register($content['provider']);
            if (class_exists($content['namespace'].'Plugin')) {
                call_user_func([$content['namespace'].'Plugin', 'activate']);
            }
            $this->runMigrations($plugin);
            $published = $this->publishAssets($plugin);
            if ($published['error']) {
                return $published;
            }
            $this->publishTranslations($plugin);

            $activatedPlugins = array_merge($activatedPlugins, [$plugin]);

            $this->saveActivatedPlugins($activatedPlugins);

            if (class_exists($content['namespace'].'Plugin')) {
                call_user_func([$content['namespace'].'Plugin', 'activated']);
            }

            $this->clearCache();

            $this->pluginManifest->generateManifest();

            $this->app['router']->getRoutes()->refreshNameLookups();
            $this->app['router']->getRoutes()->refreshActionLookups();
            event(new ActivatedPluginEvent($plugin));

            return [
                'error' => false,
                'message' => trans('packages/plugin-management::plugin.activate_success'),
            ];
        }

        return [
            'error' => true,
            'message' => trans('packages/plugin-management::plugin.activated_already'),
        ];
    }

    protected function validate(string $plugin): array
    {
        if (! preg_match('/\A[a-z0-9][a-z0-9_-]*\z/', $plugin)) {
            return ['error' => true, 'message' => 'Invalid plugin name.'];
        }

        $location = plugin_path($plugin);

        if (! $this->files->isDirectory($location)) {
            return [
                'error' => true,
                'message' => trans('packages/plugin-management::plugin.plugin_not_exist'),
            ];
        }

        if (! $this->getPluginInfo($plugin)) {
            return [
                'error' => true,
                'message' => trans('packages/plugin-management::plugin.missing_json_file'),
            ];
        }

        return [
            'error' => false,
        ];
    }

    public function publishTranslations(string $plugin): void
    {
        if ($this->files->isDirectory(plugin_path($plugin.'/resources/lang'))) {
            $publishedPath = lang_path('vendor').'/'.$this->getPluginNamespace($plugin);
            $this->files->copyDirectory(plugin_path($plugin.'/resources/lang'), $publishedPath);
        }
    }

    public function publishAssets(string $plugin): array
    {
        $validate = $this->validate($plugin);

        if ($validate['error']) {
            return $validate;
        }

        $pluginPath = public_path('vendor/core/plugins');

        if (! $this->files->isDirectory($pluginPath)) {
            $this->files->makeDirectory($pluginPath, 0755, true);
        }

        if (! $this->files->isWritable($pluginPath)) {
            return [
                'error' => true,
                'message' => trans(
                    'packages/plugin-management::plugin.folder_is_not_writeable',
                    ['name' => $pluginPath]
                ),
            ];
        }

        $publishedPath = public_path('vendor/core/'.$this->getPluginNamespace($plugin));

        $this->files->ensureDirectoryExists($publishedPath);

        if ($this->files->isDirectory(plugin_path($plugin.'/public'))) {
            $this->files->copyDirectory(plugin_path($plugin.'/public'), $publishedPath);
        }

        if ($this->files->exists(plugin_path($plugin.'/screenshot.png'))) {
            $this->files->copy(plugin_path($plugin.'/screenshot.png'), $publishedPath.'/screenshot.png');
        }

        return [
            'error' => false,
            'message' => trans('packages/plugin-management::plugin.published_assets_success', ['name' => $plugin]),
        ];
    }

    public function remove(string $plugin, bool $inactiveOnly = false): array
    {
        $validate = $this->validate($plugin);

        if ($validate['error']) {
            return $validate;
        }

        if ($inactiveOnly) {
            $active = get_active_plugins();

            if (in_array($plugin, $active, true)) {
                return ['error' => true, 'message' => trans('packages/plugin-management::plugin.deactivate_before_removing')];
            }

            if ($dependents = $this->activeDependents($plugin, $active)) {
                return ['error' => true, 'message' => trans('packages/plugin-management::plugin.required_before_removing', [
                    'plugins' => implode(', ', $dependents),
                ])];
            }
        }

        $this->clearCache();

        if (! $inactiveOnly) {
            $this->deactivate($plugin);
        }

        $content = $this->getPluginInfo($plugin);

        if (! empty($content)) {
            if (! class_exists($content['provider'])) {
                $loader = new ClassLoader;
                $loader->setPsr4($content['namespace'], plugin_path($plugin.'/src'));
                $loader->register(true);
            }

            Schema::disableForeignKeyConstraints();

            try {
                if (class_exists($content['namespace'].'Plugin')) {
                    call_user_func([$content['namespace'].'Plugin', 'remove']);
                }
            } catch (Throwable $exception) {
                if ($inactiveOnly) {
                    throw $exception;
                }

                BaseHelper::logError($exception);
            } finally {
                Schema::enableForeignKeyConstraints();
            }
        }

        $location = plugin_path($plugin);

        $migrations = [];
        foreach (BaseHelper::scanFolder($location.'/database/migrations') as $file) {
            $migrations[] = pathinfo($file, PATHINFO_FILENAME);
        }

        DB::table('migrations')->whereIn('migration', $migrations)->delete();

        $this->files->deleteDirectory($location);

        if ($inactiveOnly && $this->files->isDirectory($location)) {
            return ['error' => true, 'message' => trans('packages/plugin-management::plugin.plugin_operation_failed')];
        }

        if (empty($this->files->directories(plugin_path()))) {
            $this->files->deleteDirectory(plugin_path());
        }

        Helper::removeModuleFiles(Str::afterLast($this->getPluginNamespace($plugin), '/'), 'plugins');

        if (class_exists($content['namespace'].'Plugin')) {
            call_user_func([$content['namespace'].'Plugin', 'removed']);
        }

        $this->clearCache();

        $this->pluginManifest->generateManifest();

        RemovedPlugin::dispatch($plugin);

        return [
            'error' => false,
            'message' => trans('packages/plugin-management::plugin.plugin_removed'),
        ];
    }

    public function deactivate(string $plugin): array
    {
        $validate = $this->validate($plugin);

        if ($validate['error']) {
            return $validate;
        }

        $activatedPlugins = get_active_plugins();
        $content = $this->getPluginInfo($plugin);

        if ($requiredBy = $this->activeDependents($plugin, $activatedPlugins)) {
            return [
                'error' => true,
                'message' => trans(
                    'packages/plugin-management::plugin.required_by_other_plugins',
                    ['plugin' => $content['name'], 'required_by' => implode(',', $requiredBy)]
                ),
            ];
        }

        $this->clearCache();

        if (! class_exists($content['provider'])) {
            $loader = new ClassLoader;
            $loader->setPsr4($content['namespace'], plugin_path($plugin.'/src'));
            $loader->register(true);
        }

        if (in_array($plugin, $activatedPlugins, true)) {
            if (class_exists($content['namespace'].'Plugin')) {
                call_user_func([$content['namespace'].'Plugin', 'deactivate']);
            }

            if (($key = array_search($plugin, $activatedPlugins, true)) !== false) {
                unset($activatedPlugins[$key]);
            }

            $this->saveActivatedPlugins($activatedPlugins);

            if (class_exists($content['namespace'].'Plugin')) {
                call_user_func([$content['namespace'].'Plugin', 'deactivated']);
            }

            $this->clearCache();

            $this->pluginManifest->generateManifest();

            DeactivatedPlugin::dispatch($plugin);

            return [
                'error' => false,
                'message' => trans('packages/plugin-management::plugin.deactivated_success'),
            ];
        }

        return [
            'error' => true,
            'message' => trans('packages/plugin-management::plugin.deactivated_already'),
        ];
    }

    public function bulk(string $action, array $plugins): array
    {
        $results = [];
        $pending = [];
        $active = get_active_plugins();
        $installed = get_installed_plugins();

        foreach ($plugins as $plugin) {
            try {
                if (! in_array($plugin, $installed, true)) {
                    $results[$plugin] = $action === 'remove'
                        ? ['status' => 'skipped']
                        : ['status' => 'failed', 'message' => trans('packages/plugin-management::plugin.invalid_plugin')];

                    continue;
                }

                if (! $this->validatePlugin($plugin)) {
                    $results[$plugin] = ['status' => 'failed', 'message' => trans('packages/plugin-management::plugin.invalid_plugin')];

                    continue;
                }

                $isActive = in_array($plugin, $active, true);

                if ($action === 'remove' && $isActive) {
                    $results[$plugin] = ['status' => 'failed', 'message' => trans('packages/plugin-management::plugin.deactivate_before_removing')];
                } elseif ($action !== 'remove' && $isActive === ($action === 'activate')) {
                    $results[$plugin] = ['status' => 'skipped'];
                } else {
                    $pending[$plugin] = $this->requiredPlugins($this->getPluginInfo($plugin));
                }
            } catch (Throwable $exception) {
                $results[$plugin] = $this->failedBulkOperation($exception);
            }
        }

        if ($action !== 'activate') {
            $dependents = array_fill_keys(array_keys($pending), []);
            foreach ($pending as $plugin => $requirements) {
                foreach ($requirements as $requirement) {
                    if (isset($dependents[$requirement])) {
                        $dependents[$requirement][] = $plugin;
                    }
                }
            }
            $pending = $dependents;
        }

        while ($pending) {
            $names = array_keys($pending);
            $ready = array_filter($pending, fn (array $blockers): bool => ! array_intersect($blockers, $names));

            if (! $ready) {
                foreach ($names as $plugin) {
                    $results[$plugin] = ['status' => 'failed', 'message' => trans('packages/plugin-management::plugin.circular_dependency_order')];
                }

                break;
            }

            foreach (array_keys($ready) as $plugin) {
                try {
                    $result = match ($action) {
                        'activate' => $this->activate($plugin),
                        'deactivate' => $this->deactivate($plugin),
                        'remove' => $this->remove($plugin, inactiveOnly: true),
                    };
                    $results[$plugin] = $result['error']
                        ? ['status' => 'failed', 'message' => $result['message']]
                        : ['status' => 'completed'];
                } catch (Throwable $exception) {
                    $results[$plugin] = $this->failedBulkOperation($exception);
                }

                unset($pending[$plugin]);
            }
        }

        $active = get_active_plugins();
        $installed = get_installed_plugins();

        return array_map(fn (string $plugin): array => [
            'id' => $plugin,
            ...$results[$plugin],
            'active' => in_array($plugin, $active, true),
            'installed' => in_array($plugin, $installed, true),
        ], $plugins);
    }

    protected function failedBulkOperation(Throwable $exception): array
    {
        report($exception);

        return ['status' => 'failed', 'message' => trans('packages/plugin-management::plugin.plugin_operation_failed')];
    }

    protected function requiredPlugins(array $content): array
    {
        return array_map(fn (string $name): string => Str::afterLast($name, '/'), $content['require'] ?? []);
    }

    protected function activeDependents(string $plugin, array $active): array
    {
        $dependents = [];

        foreach ($active as $name) {
            $content = $this->getPluginInfo($name);

            if ($content && in_array($plugin, $this->requiredPlugins($content), true)) {
                $dependents[$name] = $content['name'];
            }
        }

        return $dependents;
    }

    public function getPluginNamespace(string $plugin): string
    {
        return $this->app['config']->get('core.base.general.plugin_namespaces.'.$plugin, $plugin);
    }

    protected function saveActivatedPlugins(array $plugins): array
    {
        $plugins = array_values($plugins);

        $availablePlugins = BaseHelper::scanFolder(plugin_path());

        $plugins = array_intersect($plugins, $availablePlugins);

        Setting::forceSet('activated_plugins', json_encode($plugins))->save();

        return $plugins;
    }

    public function clearCache(): void
    {
        Helper::clearCache();
        $cacheService = ClearCacheService::make();

        $cacheService->clearConfig();
        $cacheService->clearRoutesCache();
    }

    public function runMigrations(string $plugin): void
    {
        $migrationPath = plugin_path($plugin.'/database/migrations');

        if (! $this->files->isDirectory($migrationPath)) {
            return;
        }

        $this->app['migrator']->run($migrationPath);
    }

    public function getDependencies(string $plugin): array
    {
        $plugin = strtolower($plugin);

        $content = $this->getPluginInfo($plugin);
        $requiredPlugins = $this->requiredPlugins($content);

        $activatedPlugins = get_active_plugins();

        foreach ($requiredPlugins as $key => $requiredPlugin) {
            if (in_array(Arr::last(explode('/', $requiredPlugin)), $activatedPlugins, true)) {
                unset($requiredPlugins[$key]);
            }
        }

        return $requiredPlugins;
    }

    public function getPluginInfo(string $plugin): array
    {
        if (! preg_match('/\A[a-z0-9][a-z0-9_-]*\z/', $plugin)) {
            return [];
        }

        $jsonFilePath = plugin_path($plugin.'/plugin.json');

        if (! $this->files->exists($jsonFilePath)) {
            return [];
        }

        return BaseHelper::getFileData($jsonFilePath);
    }

    public function validatePlugin(string $plugin, bool $throw = false): bool
    {
        $content = $this->getPluginInfo($plugin);

        $rules = [
            'id' => ['nullable', 'string', 'max:100'],
            'name' => ['required', 'string', 'max:100'],
            'namespace' => ['required', 'string', 'max:200'],
            'provider' => ['required', 'string', 'max:250'],
            'author' => ['nullable', 'string', 'max:120'],
            'url' => ['nullable', 'string', 'url', 'max:255'],
            'version' => ['nullable', 'string', 'max:30'],
            'description' => ['nullable', 'string', 'max:400'],
            'require' => ['nullable', 'array', 'max:10'],
            'minimum_core_version' => ['nullable', 'string', 'regex:/^[0-9]+\.[0-9]+\.[0-9]+$/'],
        ];

        if ($throw) {
            $rules['id'] = ['required', 'string', 'max:100'];
        }

        $validator = Validator::make($content, $rules);

        $passes = $validator->passes();

        if (! $passes) {
            logger()->info($validator->getMessageBag()->toJson());

            if ($throw) {
                throw new Exception($validator->getMessageBag()->toJson());
            }
        }

        return $passes;
    }

    public function getInstalledPluginIds(): array
    {
        $installedPlugins = [];
        $plugins = BaseHelper::scanFolder(plugin_path());

        if (! empty($plugins)) {
            foreach ($plugins as $plugin) {
                $getInfoPlugin = $this->getPluginInfo($plugin);

                if (! empty($getInfoPlugin['id'])) {
                    $installedPlugins[$getInfoPlugin['id']] = $getInfoPlugin['version'];
                }
            }
        }

        return $installedPlugins;
    }
}
