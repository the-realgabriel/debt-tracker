<?php

namespace Database\Factories;

use App\DebitChargeStatus;
use App\Models\Customer;
use App\Models\DirectDebitCharge;
use App\Models\DirectDebitMandate;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<DirectDebitCharge>
 */
class DirectDebitChargeFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'customer_id' => Customer::factory(),
            'direct_debit_mandate_id' => DirectDebitMandate::factory()->active(),
            'transaction_id' => null,
            'reference' => 'dd-'.Str::lower(Str::random(16)),
            'amount_kobo' => 500000,
            'currency' => 'NGN',
            'status' => DebitChargeStatus::Pending,
            'gateway_response' => null,
            'paid_at' => null,
            'billing_period' => now()->format('Y-m'),
            'meta' => null,
        ];
    }
}
