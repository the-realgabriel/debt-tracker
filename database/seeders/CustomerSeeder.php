<?php

namespace Database\Seeders;

use App\MandateStatus;
use App\Models\Customer;
use App\Models\DirectDebitMandate;
use App\Models\FinancialRecord;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class CustomerSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed realistic corporate borrower organizations with Direct Debit & financial records.
     */
    public function run(): void
    {
        $dueDay = min(today()->day, 28);

        $organizations = [
            [
                'email' => 'treasury@koralogistics.ng',
                'name' => 'Kora Logistics Ltd',
                'registration_number' => 'RC-1849201',
                'industry' => 'Logistics & Supply Chain',
                'contact_person' => 'Chidinma Okafor (CFO)',
                'phone' => '+234 809 412 8810',
                'address_street' => '14 Adeola Odeku Street',
                'address_city' => 'Victoria Island',
                'address_state' => 'Lagos',
                'auto_pay_enabled' => true,
                'auto_pay_day' => $dueDay,
                'auto_pay_amount' => 1250000,
                'credit_limit' => 15000000,
                'mandate_status' => MandateStatus::Active,
                'bank_name' => 'Guaranty Trust Bank',
                'bank_code' => '058',
                'account_number' => '0241890452',
                'seed_record' => [
                    'document_type' => 'bank_statement',
                    'original_name' => 'kora-logistics-gtb-6mo-statement.pdf',
                    'period_label' => 'Jun – Nov 2026 (6 months)',
                ],
            ],
            [
                'email' => 'finance@meridianagro.ng',
                'name' => 'Meridian Agro-Processing Plc',
                'registration_number' => 'RC-1520934',
                'industry' => 'Agro-Processing',
                'contact_person' => 'Ibrahim Danjuma (Finance Director)',
                'phone' => '+234 803 778 3319',
                'address_street' => '28 Industrial Estate Road',
                'address_city' => 'Ikeja',
                'address_state' => 'Lagos',
                'auto_pay_enabled' => true,
                'auto_pay_day' => $dueDay,
                'auto_pay_amount' => 1800000,
                'credit_limit' => 25000000,
                'mandate_status' => MandateStatus::Active,
                'bank_name' => 'Zenith Bank',
                'bank_code' => '057',
                'account_number' => '1019482716',
                'seed_record' => [
                    'document_type' => 'audited_financials',
                    'original_name' => 'meridian-agro-fy2025-audited.pdf',
                    'period_label' => 'FY 2025 Audited + Q1–Q3 2026',
                ],
            ],
            [
                'email' => 'accounts@heliosenergy.ng',
                'name' => 'Helios Solar & Storage Ltd',
                'registration_number' => 'RC-2093412',
                'industry' => 'Renewable Energy',
                'contact_person' => 'Tunde Adebayo (Head of Treasury)',
                'phone' => '+234 812 904 1142',
                'address_street' => '7 Aminu Kano Crescent',
                'address_city' => 'Wuse II',
                'address_state' => 'Abuja',
                'auto_pay_enabled' => true,
                'auto_pay_day' => min($dueDay + 4, 28),
                'auto_pay_amount' => 950000,
                'credit_limit' => 12000000,
                'mandate_status' => MandateStatus::Pending,
                'bank_name' => 'Access Bank',
                'bank_code' => '044',
                'account_number' => '0084192837',
                'seed_record' => [
                    'document_type' => 'bank_statement',
                    'original_name' => 'helios-solar-access-bank-q3.csv',
                    'period_label' => 'Jul – Nov 2026 (5 months)',
                ],
            ],
            [
                'email' => 'billing@vanguardmed.ng',
                'name' => 'Vanguard MedTech Diagnostics',
                'registration_number' => 'RC-1988410',
                'industry' => 'Healthcare & Diagnostics',
                'contact_person' => 'Dr. Ngozi Eze (Managing Partner)',
                'phone' => '+234 805 621 4409',
                'address_street' => '42 Admiralty Way',
                'address_city' => 'Lekki Phase 1',
                'address_state' => 'Lagos',
                'auto_pay_enabled' => true,
                'auto_pay_day' => min($dueDay + 6, 28),
                'auto_pay_amount' => null,
                'credit_limit' => 10000000,
                'mandate_status' => MandateStatus::Active,
                'bank_name' => 'Stanbic IBTC Bank',
                'bank_code' => '221',
                'account_number' => '0042918364',
                'seed_record' => null,
            ],
            [
                'email' => 'ops@apexbuildco.ng',
                'name' => 'Apex BuildCo Infrastructure',
                'registration_number' => 'RC-1762091',
                'industry' => 'Construction & Engineering',
                'contact_person' => 'Sadiq Bello (Commercial Lead)',
                'phone' => '+234 802 553 7901',
                'address_street' => '19 Trans-Amadi Road',
                'address_city' => 'Port Harcourt',
                'address_state' => 'Rivers',
                'auto_pay_enabled' => false,
                'auto_pay_day' => null,
                'auto_pay_amount' => null,
                'credit_limit' => 18000000,
                'mandate_status' => null,
                'bank_name' => null,
                'bank_code' => null,
                'account_number' => null,
                'seed_record' => null,
            ],
        ];

        foreach ($organizations as $item) {
            $customer = Customer::query()->firstOrCreate(
                ['email' => $item['email']],
                [
                    'name' => $item['name'],
                    'registration_number' => $item['registration_number'],
                    'industry' => $item['industry'],
                    'contact_person' => $item['contact_person'],
                    'phone' => $item['phone'],
                    'address_street' => $item['address_street'],
                    'address_city' => $item['address_city'],
                    'address_state' => $item['address_state'],
                    'auto_pay_enabled' => $item['auto_pay_enabled'],
                    'auto_pay_day' => $item['auto_pay_day'],
                    'auto_pay_amount' => $item['auto_pay_amount'],
                    'credit_limit' => $item['credit_limit'],
                ],
            );

            if ($item['mandate_status'] !== null && ! $customer->directDebitMandates()->exists()) {
                $isActive = $item['mandate_status'] === MandateStatus::Active;

                DirectDebitMandate::query()->create([
                    'customer_id' => $customer->id,
                    'reference' => 'dd-seed-'.$customer->id.'-'.substr(md5($item['email']), 0, 8),
                    'status' => $item['mandate_status'],
                    'authorization_code' => $isActive ? 'AUTH_seed_'.$customer->id : null,
                    'bank_code' => $item['bank_code'],
                    'bank_name' => $item['bank_name'],
                    'account_number' => $item['account_number'],
                    'redirect_url' => $isActive ? null : 'https://checkout.paystack.com/demo-mandate-'.$customer->id,
                    'authorized_at' => $isActive ? now()->subDays(18) : null,
                ]);
            }

            if ($item['seed_record'] !== null && ! $customer->financialRecords()->exists()) {
                FinancialRecord::query()->create([
                    'customer_id' => $customer->id,
                    'document_type' => $item['seed_record']['document_type'],
                    'original_name' => $item['seed_record']['original_name'],
                    'storage_path' => 'financial-records/seed/'.$item['seed_record']['original_name'],
                    'mime_type' => str_ends_with($item['seed_record']['original_name'], '.csv')
                        ? 'text/csv'
                        : 'application/pdf',
                    'size_bytes' => 384200,
                    'period_label' => $item['seed_record']['period_label'],
                    'status' => 'pending_assessment',
                ]);
            }
        }
    }
}
