<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\AutoPaymentController;
use App\Http\Controllers\CustomerController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DirectDebitController;
use App\Http\Controllers\FinancialRecordController;
use App\Http\Controllers\RiskAssessmentController;
use App\Http\Controllers\TransactionController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->name('api.v1.')->group(function (): void {
    Route::get('/csrf-cookie', [AuthController::class, 'csrfCookie'])->name('csrf');
    Route::get('/session', [AuthController::class, 'session'])->name('session');

    Route::prefix('/auth')->name('auth.')->group(function (): void {
        Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login')->name('login');
        Route::post('/register', [AuthController::class, 'register'])->name('register');
        Route::post('/logout', [AuthController::class, 'logout'])->middleware('auth')->name('logout');
    });

    Route::middleware('auth')->group(function (): void {
        Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');
        Route::get('/risk', [RiskAssessmentController::class, 'index'])->name('risk.index');

        Route::apiResource('customers', CustomerController::class);

        Route::prefix('/customers/{customer}/financial-records')
            ->scopeBindings()
            ->name('customers.financial-records.')
            ->group(function (): void {
                Route::post('/', [FinancialRecordController::class, 'store'])->name('store');
                Route::delete('/{financialRecord}', [FinancialRecordController::class, 'destroy'])->name('destroy');
            });

        Route::get('/direct-debit/banks', [DirectDebitController::class, 'banks'])->name('direct-debit.banks');
        Route::prefix('/customers/{customer}/direct-debit')
            ->scopeBindings()
            ->name('customers.direct-debit.')
            ->group(function (): void {
                Route::post('/initialize', [DirectDebitController::class, 'initialize'])->name('initialize');
                Route::post('/{directDebitMandate}/verify', [DirectDebitController::class, 'verify'])->name('verify');
                Route::post('/{directDebitMandate}/activation-charge', [DirectDebitController::class, 'triggerActivationCharge'])->name('activation-charge');
                Route::post('/{directDebitMandate}/charge', [DirectDebitController::class, 'charge'])->name('charge');
                Route::delete('/{directDebitMandate}', [DirectDebitController::class, 'deactivate'])->name('deactivate');
                Route::post('/charges/{directDebitCharge}/verify', [DirectDebitController::class, 'verifyCharge'])->name('charges.verify');
            });

        Route::apiResource('transactions', TransactionController::class)->only(['index', 'store', 'destroy']);

        Route::post('/auto-pay/run', [AutoPaymentController::class, 'run'])->name('auto-pay.run');
    });
});
