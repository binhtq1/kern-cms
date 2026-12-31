<?php

namespace Kern\PluginManagement\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Kern\Base\Http\Responses\BaseHttpResponse;
use Kern\Setting\Facades\Setting;
use Symfony\Component\HttpFoundation\Response;

class LockPluginChanges
{
    public function handle(Request $request, Closure $next): Response
    {
        $path = storage_path('framework/kern-plugin-changes.lock');
        File::ensureDirectoryExists(dirname($path));
        $lock = fopen($path, 'c');

        if (! $lock) {
            abort(503);
        }

        try {
            if (! flock($lock, LOCK_EX | LOCK_NB)) {
                return BaseHttpResponse::make()
                    ->setError()
                    ->setCode(409)
                    ->setMessage(trans('packages/plugin-management::plugin.changes_in_progress'))
                    ->toResponse($request);
            }

            // Plugin providers may have loaded this setting before the lock was acquired.
            Setting::load(true);

            return $next($request);
        } finally {
            fclose($lock);
        }
    }
}
