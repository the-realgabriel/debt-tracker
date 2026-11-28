<?php

namespace Database\Seeders;

use App\Models\Customer;
use App\Models\Transaction;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class TransactionSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Give each demo organization institutional loan disbursements and scheduled repayments.
     */
    public function run(): void
    {
        $ledgers = [
            'treasury@koralogistics.ng' => [
                ['type' => 'debt', 'amount' => 8500000, 'description' => 'Fleet working capital tranche #1', 'days_ago' => 28],
                ['type' => 'payment', 'amount' => 2500000, 'description' => 'Direct debit installment #1', 'days_ago' => 16],
                ['type' => 'debt', 'amount' => 3200000, 'description' => 'Port clearing bridge facility', 'days_ago' => 9],
                ['type' => 'payment', 'amount' => 1250000, 'description' => 'Direct debit installment #2', 'days_ago' => 3],
            ],
            'finance@meridianagro.ng' => [
                ['type' => 'debt', 'amount' => 14000000, 'description' => 'Harvest procurement credit line', 'days_ago' => 24],
                ['type' => 'payment', 'amount' => 4200000, 'description' => 'Direct debit settlement', 'days_ago' => 12],
                ['type' => 'payment', 'amount' => 1800000, 'description' => 'Direct debit installment', 'days_ago' => 4],
            ],
            'accounts@heliosenergy.ng' => [
                ['type' => 'debt', 'amount' => 6800000, 'description' => 'Inverter inventory financing', 'days_ago' => 19],
                ['type' => 'payment', 'amount' => 2100000, 'description' => 'Bank transfer repayment', 'days_ago' => 7],
            ],
            'billing@vanguardmed.ng' => [
                ['type' => 'debt', 'amount' => 5400000, 'description' => 'Diagnostic equipment lease loan', 'days_ago' => 21],
                ['type' => 'payment', 'amount' => 3900000, 'description' => 'Direct debit repayment', 'days_ago' => 6],
            ],
            'ops@apexbuildco.ng' => [
                ['type' => 'debt', 'amount' => 9200000, 'description' => 'Contract mobilization advance', 'days_ago' => 14],
                ['type' => 'payment', 'amount' => 1500000, 'description' => 'Partial mobilization repayment', 'days_ago' => 2],
            ],
        ];

        Customer::query()->orderBy('id')->each(function (Customer $customer) use ($ledgers): void {
            if ($customer->transactions()->exists()) {
                return;
            }

            $entries = $ledgers[$customer->email] ?? [
                ['type' => 'debt', 'amount' => 4000000, 'description' => 'Working capital loan', 'days_ago' => 15],
                ['type' => 'payment', 'amount' => 1000000, 'description' => 'Scheduled repayment', 'days_ago' => 4],
            ];

            foreach ($entries as $entry) {
                Transaction::factory()->for($customer)->create([
                    'type' => $entry['type'],
                    'amount' => $entry['amount'],
                    'description' => $entry['description'],
                    'transaction_date' => today()->subDays($entry['days_ago']),
                ]);
            }
        });
    }
}
