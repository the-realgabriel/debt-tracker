<?php

namespace Database\Factories;

use App\Models\Customer;
use App\Models\FinancialRecord;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<FinancialRecord>
 */
class FinancialRecordFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'customer_id' => Customer::factory(),
            'document_type' => 'bank_statement',
            'original_name' => 'corporate-statement-6mo.pdf',
            'storage_path' => 'financial-records/sample-statement.pdf',
            'mime_type' => 'application/pdf',
            'size_bytes' => 245760,
            'period_label' => 'Last 6 months',
            'status' => 'pending_assessment',
            'notes' => null,
            'assessed_at' => null,
        ];
    }
}
