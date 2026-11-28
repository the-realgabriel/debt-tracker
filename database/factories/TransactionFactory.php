<?php

namespace Database\Factories;

use App\Models\Customer;
use App\Models\Transaction;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Transaction>
 */
class TransactionFactory extends Factory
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
            'type' => 'debt',
            'amount' => fake()->randomFloat(2, 5, 200),
            'description' => fake()->randomElement(['Groceries', 'Household items', 'Snacks', 'Phone recharge']),
            'transaction_date' => fake()->dateTimeBetween('-3 months', 'now'),
        ];
    }

    /**
     * A entry that reduces what the customer owes.
     */
    public function payment(): static
    {
        return $this->state(fn (array $attributes): array => [
            'type' => 'payment',
            'description' => 'Cash payment',
        ]);
    }
}
