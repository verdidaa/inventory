<?php

use App\Http\Controllers\InventoryController;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('app');
});

Route::prefix('api')->controller(InventoryController::class)->group(function (): void {
    Route::get('/inventory', 'index')->name('inventory.index');
    Route::post('/products', 'storeProduct')->name('products.store');
    Route::put('/products/{product}', 'updateProduct')->name('products.update');
    Route::delete('/products/{product}', 'deleteProduct')->name('products.destroy');
    Route::post('/products/{product}/stock-movements', 'storeMovement')->name('products.movements.store');
    Route::post('/categories', 'storeCategory')->name('categories.store');
    Route::post('/suppliers', 'storeSupplier')->name('suppliers.store');
});
