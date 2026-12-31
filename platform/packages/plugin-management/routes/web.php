<?php

use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Route;
use Kern\Base\Facades\AdminHelper;
use Kern\Base\Http\Middleware\HandleAdminInertiaRequests;
use Kern\PluginManagement\Http\Controllers\PluginManagementController;
use Kern\PluginManagement\Http\Middleware\LockPluginChanges;

AdminHelper::registerRoutes(function (): void {
    Route::middleware(HandleAdminInertiaRequests::class.':maintenance')->group(function (): void {
        Route::prefix('plugins')->group(function (): void {
            Route::get('', fn (): RedirectResponse => redirect()->route('plugins.index'));
            Route::get('installed', [PluginManagementController::class, 'index'])->name('plugins.index');
            Route::post('check-requirement', [PluginManagementController::class, 'checkRequirement'])->name('plugins.check-requirement')->permission('plugins.edit');

            Route::middleware(['preventDemo', LockPluginChanges::class])->group(function (): void {
                Route::post('bulk', [PluginManagementController::class, 'bulk'])->name('plugins.bulk')->permission(['plugins.edit', 'plugins.remove']);
                Route::put('status', [PluginManagementController::class, 'update'])->name('plugins.change.status')->permission('plugins.edit');
                Route::delete('{plugin}', [PluginManagementController::class, 'destroy'])->name('plugins.remove')->permission('plugins.remove')->where('plugin', '[a-z0-9][a-z0-9_-]*');
            });
        });

    });
});
