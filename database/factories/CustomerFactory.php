<?php

namespace Database\Factories;

use App\Models\Customer;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Customer>
 */
class CustomerFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $industries = [
            'Logistics & Supply Chain',
            'Agro-Processing',
            'Healthcare & Diagnostics',
            'Renewable Energy',
            'Manufacturing',
            'Commercial Real Estate',
            'Wholesale Distribution',
        ];

        return [
            'name' => fake()->company(),
            'registration_number' => 'RC-'.fake()->numerify('#######'),
            'industry' => fake()->randomElement($industries),
            'contact_person' => fake()->name(),
            'email' => fake()->unique()->companyEmail(),
            'phone' => fake()->optional()->phoneNumber(),
            'auto_pay_enabled' => false,
            'auto_pay_day' => null,
            'auto_pay_amount' => null,
            'credit_limit' => fake()->randomElement([5000000, 10000000, 15000000, 25000000]),
            'risk_score' => null,
            'risk_tier' => null,
        ];
    }

    /**
     * An organization with an active monthly repayment schedule.
     */
    public function withAutoPay(int $day, ?float $amount = null): static
    {
        return $this->state(fn (array $attributes): array => [
            'auto_pay_enabled' => true,
            'auto_pay_day' => $day,
            'auto_pay_amount' => $amount,
        ]);
    }
}
