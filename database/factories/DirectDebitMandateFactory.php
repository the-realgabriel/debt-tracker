<?php

namespace Database\Factories;

use App\MandateStatus;
use App\Models\Customer;
use App\Models\DirectDebitMandate;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<DirectDebitMandate>
 */
class DirectDebitMandateFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'customer_id' => Customer::factory(),
            'reference' => 'ref_'.Str::lower(Str::random(16)),
            'access_code' => Str::lower(Str::random(15)),
            'redirect_url' => 'https://checkout.paystack.com/'.Str::lower(Str::random(15)),
            'status' => MandateStatus::Pending,
            'authorization_code' => null,
            'paystack_authorization_id' => null,
            'paystack_mandate_id' => null,
            'bank_code' => '044',
            'bank_name' => 'Access Bank',
            'account_number' => '0123456789',
            'authorized_at' => null,
            'revoked_at' => null,
            'last_error' => null,
            'meta' => null,
        ];
    }

    public function active(?int $hoursAgo = 7): static
    {
        return $this->state(fn (array $attributes): array => [
            'status' => MandateStatus::Active,
            'authorization_code' => 'AUTH_'.Str::random(10),
            'paystack_authorization_id' => fake()->numberBetween(100000000, 999999999),
            'paystack_mandate_id' => fake()->numberBetween(100000, 999999),
            'authorized_at' => $hoursAgo === null ? now() : now()->subHours($hoursAgo),
        ]);
    }

    public function revoked(): static
    {
        return $this->state(fn (array $attributes): array => [
            'status' => MandateStatus::Revoked,
            'authorization_code' => 'AUTH_'.Str::random(10),
            'revoked_at' => now(),
        ]);
    }
}
