<?php

use App\Controllers\CustomersController;
use App\Controllers\OfflineController;
use CodeIgniter\Router\RouteCollection;

/** @var RouteCollection $routes */

// Customers Routes Online
$routes->group('customers', function ($routes) {
    $routes->get('/', [CustomersController::class, 'index']);
    $routes->get('create', [CustomersController::class, 'create']);
    $routes->post('store', [CustomersController::class, 'store']);
    $routes->get('show/(:num)', [CustomersController::class, 'show']);
    $routes->get('edit/(:num)', [CustomersController::class, 'edit']);
    $routes->post('update/(:num)', [CustomersController::class, 'update']);
    $routes->delete('delete/(:num)', [CustomersController::class, 'delete']);
});

// Offline & PWA Routes
$routes->group('offline', function ($routes) {
    $routes->get('/', [OfflineController::class, 'index']);
    $routes->get('create', [OfflineController::class, 'create']);
    $routes->post('store', [OfflineController::class, 'store']);
    $routes->get('show/(:any)', [OfflineController::class, 'show']);
    $routes->get('edit/(:any)', [OfflineController::class, 'edit']);
    $routes->post('update/(:any)', [OfflineController::class, 'update']);
    $routes->delete('delete/(:any)', [OfflineController::class, 'delete']);
});

// Sync Route: api/customers/sync
$routes->post('api/customers/sync', [OfflineController::class, 'sync']);
$routes->get('api/customers/sync/initial', [OfflineController::class, 'initialSync']);