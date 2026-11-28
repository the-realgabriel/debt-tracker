<?php

use App\Http\Controllers\DirectDebitController;
use App\Http\Controllers\PaystackWebhookController;
use App\Http\Controllers\SpaController;
use Illuminate\Support\Facades\Route;

Route::redirect('/', '/dashboard');

Route::post('/webhooks/paystack', PaystackWebhookController::class)->name('webhooks.paystack');

Route::get('/customers/{customer}/direct-debit/callback', [DirectDebitController::class, 'callback'])
    ->middleware('auth')
    ->name('customers.direct-debit.callback');

Route::get('/dashboard', SpaController::class)->name('dashboard');
Route::get('/login', SpaController::class)->name('login');
Route::get('/register', SpaController::class)->name('register');

Route::get('/{any}', SpaController::class)
    ->where('any', '^(?!api|webhooks|up).*$')
    ->name('spa');
