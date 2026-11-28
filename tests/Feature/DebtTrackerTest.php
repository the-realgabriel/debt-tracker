<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DebtTrackerTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->actingAs(User::factory()->create());
    }

    public function test_dashboard_api_returns_recorded_amounts(): void
    {
        $customer = Customer::factory()->create(['name' => 'Ada Okafor']);
        Transaction::factory()->for($customer)->create(['type' => 'debt', 'amount' => 100]);

        $this->getJson(route('api.v1.dashboard'))
            ->assertOk()
            ->assertJsonPath('totals.credit', 100)
            ->assertJsonPath('recent_transactions.0.customer_name', 'Ada Okafor');
    }

    public function test_customers_api_returns_balance_list(): void
    {
        Customer::factory()->create(['name' => 'John Mensah']);

        $this->getJson(route('api.v1.customers.index'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'John Mensah');
    }

    public function test_customer_can_be_created_updated_and_deleted(): void
    {
        $created = $this->postJson(route('api.v1.customers.store'), [
            'name' => 'John Mensah',
            'phone' => '080 1234 5678',
        ])
            ->assertCreated()
            ->assertJsonPath('data.name', 'John Mensah');

        $customerId = $created->json('data.id');
        $this->assertDatabaseHas('customers', ['id' => $customerId, 'name' => 'John Mensah']);

        $this->putJson(route('api.v1.customers.update', $customerId), [
            'name' => 'John Mensah Ventures',
            'phone' => '080 9999 0000',
        ])
            ->assertOk()
            ->assertJsonPath('data.name', 'John Mensah Ventures');

        $this->deleteJson(route('api.v1.customers.destroy', $customerId))
            ->assertOk();

        $this->assertDatabaseMissing('customers', ['id' => $customerId]);
    }

    public function test_auto_pay_settings_can_be_saved(): void
    {
        $this->postJson(route('api.v1.customers.store'), [
            'name' => 'Zainab Bello',
            'auto_pay_enabled' => true,
            'auto_pay_day' => 5,
            'auto_pay_amount' => 25,
        ])->assertCreated();

        $this->assertDatabaseHas('customers', [
            'name' => 'Zainab Bello',
            'auto_pay_enabled' => true,
            'auto_pay_day' => 5,
            'auto_pay_amount' => 25,
        ]);
    }

    public function test_balance_updates_when_entries_are_added_and_deleted(): void
    {
        $customer = Customer::factory()->create();

        $this->postJson(route('api.v1.transactions.store'), [
            'customer_id' => $customer->id,
            'type' => 'debt',
            'amount' => 100,
            'transaction_date' => today()->toDateString(),
        ])->assertCreated();

        $payment = $this->postJson(route('api.v1.transactions.store'), [
            'customer_id' => $customer->id,
            'type' => 'payment',
            'amount' => 40,
            'transaction_date' => today()->toDateString(),
        ])->assertCreated();

        $this->assertSame(60.0, $customer->fresh()->balance());

        $this->deleteJson(route('api.v1.transactions.destroy', $payment->json('data.id')))
            ->assertOk();

        $this->assertSame(100.0, $customer->fresh()->balance());
    }

    public function test_payment_cannot_exceed_balance(): void
    {
        $customer = Customer::factory()->create();
        Transaction::factory()->for($customer)->create(['type' => 'debt', 'amount' => 50]);

        $this->postJson(route('api.v1.transactions.store'), [
            'customer_id' => $customer->id,
            'type' => 'payment',
            'amount' => 60,
            'transaction_date' => today()->toDateString(),
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'amount' => 'This payment is larger than the outstanding balance.',
            ]);
    }

    public function test_auto_pay_records_one_payment_for_due_customers(): void
    {
        $dueCustomer = Customer::factory()->withAutoPay(today()->day, 25)->create();
        Transaction::factory()->for($dueCustomer)->create(['type' => 'debt', 'amount' => 100]);

        $otherCustomer = Customer::factory()->create();
        Transaction::factory()->for($otherCustomer)->create(['type' => 'debt', 'amount' => 100]);

        $this->postJson(route('api.v1.auto-pay.run'))
            ->assertOk()
            ->assertJsonPath('summary.processed', 1);

        $this->postJson(route('api.v1.auto-pay.run'))
            ->assertOk()
            ->assertJsonPath('summary.processed', 0);

        $this->assertSame(1, Transaction::query()
            ->where('customer_id', $dueCustomer->id)
            ->where('type', 'payment')
            ->where('description', 'Automatic payment')
            ->count());

        $this->assertDatabaseMissing('transactions', [
            'customer_id' => $otherCustomer->id,
            'type' => 'payment',
        ]);
    }
}
