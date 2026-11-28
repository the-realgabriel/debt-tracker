<?php

namespace App\Http\Controllers;

use App\DebitChargeStatus;
use App\Exceptions\Paystack\PaystackException;
use App\Models\Customer;
use App\Services\Paystack\DirectDebitService;
use App\Services\Paystack\PaystackClient;
use Illuminate\Http\JsonResponse;

class AutoPaymentController extends Controller
{
    public function __construct(
        private readonly DirectDebitService $directDebit,
        private readonly PaystackClient $paystack,
    ) {}

    /**
     * Collect scheduled payments for customers whose auto-pay day has arrived.
     *
     * Uses Paystack Direct Debit when Paystack is configured and the customer has an
     * active, ready mandate; otherwise falls back to simulated ledger entries.
     */
    public function run(): JsonResponse
    {
        $processed = 0;
        $pending = 0;
        $failed = 0;
        $billingPeriod = today()->format('Y-m');
        $paystackReady = $this->paystack->isConfigured();

        Customer::query()
            ->where('auto_pay_enabled', true)
            ->whereNotNull('auto_pay_day')
            ->where('auto_pay_day', '<=', today()->day)
            ->withBalances()
            ->with('activeDirectDebitMandate')
            ->orderBy('name')
            ->each(function (Customer $customer) use (
                $billingPeriod,
                $paystackReady,
                &$processed,
                &$pending,
                &$failed,
            ): void {
                if ($customer->balance() <= 0) {
                    return;
                }

                $amount = $customer->auto_pay_amount
                    ? min((float) $customer->auto_pay_amount, $customer->balance())
                    : $customer->balance();

                $mandate = $customer->activeDirectDebitMandate;

                if ($paystackReady && $mandate !== null && $mandate->isReadyToCharge()) {
                    $alreadyCollectedForPeriod = $customer->directDebitCharges()
                        ->where('billing_period', $billingPeriod)
                        ->whereIn('status', [DebitChargeStatus::Pending->value, DebitChargeStatus::Success->value])
                        ->exists();

                    if ($alreadyCollectedForPeriod) {
                        return;
                    }

                    try {
                        $charge = $this->directDebit->chargeMandate(
                            mandate: $mandate,
                            amountMajor: $amount,
                            billingPeriod: $billingPeriod,
                        );

                        if ($charge->status === DebitChargeStatus::Success) {
                            $processed++;
                        } elseif ($charge->status === DebitChargeStatus::Pending) {
                            $pending++;
                        } else {
                            $failed++;
                        }
                    } catch (PaystackException) {
                        $failed++;
                    }

                    return;
                }

                $alreadyPaidToday = $customer->transactions()
                    ->where('type', 'payment')
                    ->where('description', 'Automatic payment')
                    ->whereDate('transaction_date', today())
                    ->exists();

                if ($alreadyPaidToday) {
                    return;
                }

                $customer->transactions()->create([
                    'type' => 'payment',
                    'amount' => round($amount, 2),
                    'description' => 'Automatic payment',
                    'transaction_date' => today(),
                ]);

                $processed++;
            });

        $parts = [];

        if ($processed > 0) {
            $parts[] = "Recorded {$processed} automatic payment(s).";
        }

        if ($pending > 0) {
            $parts[] = "{$pending} direct debit charge(s) pending confirmation.";
        }

        if ($failed > 0) {
            $parts[] = "{$failed} direct debit charge(s) failed.";
        }

        $message = $parts === []
            ? 'No automatic payments were due today.'
            : implode(' ', $parts);

        return response()->json([
            'message' => $message,
            'summary' => [
                'processed' => $processed,
                'pending' => $pending,
                'failed' => $failed,
            ],
        ]);
    }
}
