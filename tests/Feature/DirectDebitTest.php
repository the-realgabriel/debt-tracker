<?php

namespace Tests\Feature;

use App\DebitChargeStatus;
use App\MandateStatus;
use App\Models\Customer;
use App\Models\DirectDebitCharge;
use App\Models\DirectDebitMandate;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class DirectDebitTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        config()->set('services.paystack.secret_key', 'sk_test_fake_secret_key');
        config()->set('services.paystack.webhook_secret', 'sk_test_fake_secret_key');
        config()->set('services.paystack.base_url', 'https://api.paystack.co');
        config()->set('services.paystack.currency', 'NGN');

        Http::preventStrayRequests();

        $this->user = User::factory()->create();
    }

    public function test_guests_cannot_access_direct_debit_endpoints(): void
    {
        $customer = Customer::factory()->create();

        $this->getJson(route('api.v1.direct-debit.banks'))->assertUnauthorized();
        $this->postJson(route('api.v1.customers.direct-debit.initialize', $customer))->assertUnauthorized();
    }

    public function test_banks_endpoint_filters_to_direct_debit_supported_banks(): void
    {
        Http::fake([
            'https://api.paystack.co/bank*' => Http::response([
                'status' => true,
                'message' => 'Banks retrieved',
                'data' => [
                    ['name' => 'Access Bank', 'code' => '044', 'available_for_direct_debit' => true, 'active' => true],
                    ['name' => 'Other MFB', 'code' => '51455', 'available_for_direct_debit' => false, 'active' => true],
                    ['name' => 'Inactive Bank', 'code' => '999', 'available_for_direct_debit' => true, 'active' => false],
                ],
            ]),
        ]);

        $this->actingAs($this->user)
            ->getJson(route('api.v1.direct-debit.banks'))
            ->assertOk()
            ->assertJsonCount(1, 'banks')
            ->assertJsonPath('banks.0.code', '044');
    }

    public function test_customer_direct_debit_mandate_can_be_initialized(): void
    {
        $customer = Customer::factory()->create([
            'email' => 'ada@example.com',
            'address_street' => '12 Allen Avenue',
            'address_city' => 'Ikeja',
            'address_state' => 'Lagos',
        ]);

        Http::fake([
            'https://api.paystack.co/customer/authorization/initialize' => Http::response([
                'status' => true,
                'message' => 'Authorization initialized',
                'data' => [
                    'redirect_url' => 'https://checkout.paystack.com/82t4mp5b5mfn51h',
                    'access_code' => '82t4mp5b5mfn51h',
                    'reference' => 'dfbzfotsrbv4n5s82t4mp5b5mfn51h',
                ],
            ]),
        ]);

        $this->actingAs($this->user)
            ->postJson(route('api.v1.customers.direct-debit.initialize', $customer))
            ->assertCreated()
            ->assertJsonPath('redirect_url', 'https://checkout.paystack.com/82t4mp5b5mfn51h')
            ->assertJsonPath('mandate.status', 'pending');

        $this->assertDatabaseHas('direct_debit_mandates', [
            'customer_id' => $customer->id,
            'reference' => 'dfbzfotsrbv4n5s82t4mp5b5mfn51h',
            'access_code' => '82t4mp5b5mfn51h',
            'status' => MandateStatus::Pending->value,
        ]);

        Http::assertSent(function (HttpRequest $request): bool {
            return $request->url() === 'https://api.paystack.co/customer/authorization/initialize'
                && $request['email'] === 'ada@example.com'
                && $request['channel'] === 'direct_debit'
                && $request['address']['city'] === 'Ikeja';
        });
    }

    public function test_initializing_mandate_requires_customer_email(): void
    {
        $customer = Customer::factory()->create(['email' => null]);

        $this->actingAs($this->user)
            ->postJson(route('api.v1.customers.direct-debit.initialize', $customer))
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Customer must have an email address before initializing Direct Debit.');
    }

    public function test_mandate_can_be_verified_and_marked_active(): void
    {
        $customer = Customer::factory()->create(['email' => 'ada@example.com']);
        $mandate = DirectDebitMandate::factory()->for($customer)->create([
            'reference' => 'ref_verify_123',
            'status' => MandateStatus::Pending,
        ]);

        Http::fake([
            'https://api.paystack.co/customer/authorization/verify/ref_verify_123' => Http::response([
                'status' => true,
                'message' => 'Authorization retrieved successfully',
                'data' => [
                    'authorization_code' => 'AUTH_JV4T9Wawdj',
                    'channel' => 'direct_debit',
                    'bank' => 'Guaranty Trust Bank',
                    'active' => true,
                    'customer' => [
                        'code' => 'CUS_24lze1c8i2zl76y',
                        'email' => 'ada@example.com',
                    ],
                ],
            ]),
        ]);

        $this->actingAs($this->user)
            ->postJson(route('api.v1.customers.direct-debit.verify', [$customer, $mandate]))
            ->assertOk()
            ->assertJsonPath('mandate.status', 'active')
            ->assertJsonPath('mandate.authorization_code', 'AUTH_JV4T9Wawdj');

        $this->assertDatabaseHas('direct_debit_mandates', [
            'id' => $mandate->id,
            'status' => MandateStatus::Active->value,
            'authorization_code' => 'AUTH_JV4T9Wawdj',
            'bank_name' => 'Guaranty Trust Bank',
        ]);

        $this->assertDatabaseHas('customers', [
            'id' => $customer->id,
            'paystack_customer_code' => 'CUS_24lze1c8i2zl76y',
        ]);
    }

    public function test_browser_callback_verifies_mandate_and_redirects_to_spa_profile(): void
    {
        $customer = Customer::factory()->create(['email' => 'callback@example.com']);
        $mandate = DirectDebitMandate::factory()->for($customer)->create([
            'reference' => 'ref_cb_99',
            'status' => MandateStatus::Pending,
        ]);

        Http::fake([
            'https://api.paystack.co/customer/authorization/verify/ref_cb_99' => Http::response([
                'status' => true,
                'message' => 'Authorization retrieved successfully',
                'data' => [
                    'authorization_code' => 'AUTH_cb99',
                    'channel' => 'direct_debit',
                    'bank' => 'Access Bank',
                    'active' => true,
                ],
            ]),
        ]);

        $this->actingAs($this->user)
            ->get(route('customers.direct-debit.callback', ['customer' => $customer, 'reference' => 'ref_cb_99']))
            ->assertRedirect("/customers/{$customer->id}?dd_callback=active");

        $this->assertDatabaseHas('direct_debit_mandates', [
            'id' => $mandate->id,
            'status' => MandateStatus::Active->value,
        ]);
    }

    public function test_active_mandate_charges_in_kobo_and_records_payment_on_ledger(): void
    {
        $customer = Customer::factory()->create(['email' => 'ada@example.com']);
        Transaction::factory()->for($customer)->create(['type' => 'debt', 'amount' => 1500.00]);
        $mandate = DirectDebitMandate::factory()->for($customer)->active(hoursAgo: 8)->create([
            'authorization_code' => 'AUTH_ready123',
        ]);

        Http::fake([
            'https://api.paystack.co/transaction/charge_authorization' => Http::response([
                'status' => true,
                'message' => 'Charge attempted',
                'data' => [
                    'status' => 'success',
                    'amount' => 50050,
                    'currency' => 'NGN',
                    'gateway_response' => 'Approved',
                    'paid_at' => now()->toIso8601String(),
                ],
            ]),
        ]);

        $this->actingAs($this->user)
            ->postJson(route('api.v1.customers.direct-debit.charge', [$customer, $mandate]), [
                'amount' => 500.50,
            ])
            ->assertOk()
            ->assertJsonPath('charge.status', 'success')
            ->assertJsonPath('charge.amount_kobo', 50050);

        Http::assertSent(function (HttpRequest $request): bool {
            return $request->url() === 'https://api.paystack.co/transaction/charge_authorization'
                && $request['email'] === 'ada@example.com'
                && $request['amount'] === 50050
                && $request['authorization_code'] === 'AUTH_ready123'
                && $request['currency'] === 'NGN';
        });

        $this->assertSame(999.50, $customer->fresh()->balance());
        $this->assertDatabaseHas('direct_debit_charges', [
            'customer_id' => $customer->id,
            'amount_kobo' => 50050,
            'status' => DebitChargeStatus::Success->value,
        ]);
    }

    public function test_mandate_cannot_be_charged_during_six_hour_cooldown(): void
    {
        $customer = Customer::factory()->create(['email' => 'ada@example.com']);
        Transaction::factory()->for($customer)->create(['type' => 'debt', 'amount' => 1000.00]);
        $mandate = DirectDebitMandate::factory()->for($customer)->active(hoursAgo: 2)->create();

        $this->actingAs($this->user)
            ->postJson(route('api.v1.customers.direct-debit.charge', [$customer, $mandate]), [
                'amount' => 250,
            ])
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Paystack requires waiting 6 hours after mandate approval before the first debit.');
    }

    public function test_mandate_routes_enforce_customer_scope_binding(): void
    {
        $customerA = Customer::factory()->create();
        $customerB = Customer::factory()->create();
        $mandateForB = DirectDebitMandate::factory()->for($customerB)->active()->create();

        $this->actingAs($this->user)
            ->postJson(route('api.v1.customers.direct-debit.verify', [$customerA, $mandateForB]))
            ->assertNotFound();
    }

    public function test_mandate_can_be_deactivated(): void
    {
        $customer = Customer::factory()->create();
        $mandate = DirectDebitMandate::factory()->for($customer)->active()->create([
            'authorization_code' => 'AUTH_revoke123',
        ]);

        Http::fake([
            'https://api.paystack.co/customer/authorization/deactivate' => Http::response([
                'status' => true,
                'message' => 'Authorization has been deactivated',
            ]),
        ]);

        $this->actingAs($this->user)
            ->deleteJson(route('api.v1.customers.direct-debit.deactivate', [$customer, $mandate]))
            ->assertOk()
            ->assertJsonPath('mandate.status', 'revoked');

        $this->assertDatabaseHas('direct_debit_mandates', [
            'id' => $mandate->id,
            'status' => MandateStatus::Revoked->value,
        ]);
    }

    public function test_webhook_rejects_invalid_signature(): void
    {
        $payload = json_encode(['event' => 'direct_debit.authorization.active', 'data' => []], JSON_THROW_ON_ERROR);

        $this->call(
            'POST',
            route('webhooks.paystack'),
            [],
            [],
            [],
            ['HTTP_X_PAYSTACK_SIGNATURE' => 'invalid-signature', 'CONTENT_TYPE' => 'application/json'],
            $payload,
        )->assertUnauthorized();
    }

    public function test_webhook_activates_mandate_and_settles_charge_idempotently(): void
    {
        $customer = Customer::factory()->create(['email' => 'borrower@example.com']);
        Transaction::factory()->for($customer)->create(['type' => 'debt', 'amount' => 2000.00]);
        $mandate = DirectDebitMandate::factory()->for($customer)->create([
            'reference' => 'ref_hook_1',
            'status' => MandateStatus::Pending,
        ]);

        $activePayload = json_encode([
            'event' => 'direct_debit.authorization.active',
            'data' => [
                'reference' => 'ref_hook_1',
                'authorization_code' => 'AUTH_webhook99',
                'authorization_id' => 1069309917,
                'mandate_id' => 1560169,
                'bank_code' => '058',
                'bank_name' => 'Guaranty Trust Bank',
                'account_number' => '0123456789',
                'customer' => [
                    'id' => 28958104,
                    'customer_code' => 'CUS_5kye9bc41uw15pb',
                    'email' => 'borrower@example.com',
                ],
                'authorized_at' => now()->subHours(7)->toIso8601String(),
            ],
        ], JSON_THROW_ON_ERROR);

        $this->postSignedWebhook($activePayload)->assertOk();

        $this->assertDatabaseHas('direct_debit_mandates', [
            'id' => $mandate->id,
            'status' => MandateStatus::Active->value,
            'authorization_code' => 'AUTH_webhook99',
            'paystack_mandate_id' => 1560169,
        ]);

        $charge = DirectDebitCharge::factory()->for($customer)->for($mandate, 'mandate')->create([
            'reference' => 'dd-charge-ref-01',
            'amount_kobo' => 75000,
            'status' => DebitChargeStatus::Pending,
        ]);

        Http::fake([
            'https://api.paystack.co/transaction/verify/dd-charge-ref-01' => Http::response([
                'status' => true,
                'message' => 'Verification successful',
                'data' => [
                    'status' => 'success',
                    'reference' => 'dd-charge-ref-01',
                    'amount' => 75000,
                    'gateway_response' => 'Successful',
                    'paid_at' => now()->toIso8601String(),
                ],
            ]),
        ]);

        $chargeSuccessPayload = json_encode([
            'event' => 'charge.success',
            'data' => [
                'reference' => 'dd-charge-ref-01',
                'amount' => 75000,
                'status' => 'success',
            ],
        ], JSON_THROW_ON_ERROR);

        $this->postSignedWebhook($chargeSuccessPayload)->assertOk();
        $this->postSignedWebhook($chargeSuccessPayload)->assertOk();

        $this->assertSame(1, Transaction::query()->where('reference', 'dd-charge-ref-01')->count());
        $this->assertSame(1250.00, $customer->fresh()->balance());
        $this->assertDatabaseHas('direct_debit_charges', [
            'id' => $charge->id,
            'status' => DebitChargeStatus::Success->value,
        ]);
    }

    public function test_auto_pay_uses_paystack_direct_debit_once_per_billing_period(): void
    {
        $customer = Customer::factory()->withAutoPay(today()->day, 400)->create([
            'email' => 'autopay@example.com',
        ]);
        Transaction::factory()->for($customer)->create(['type' => 'debt', 'amount' => 1000]);
        DirectDebitMandate::factory()->for($customer)->active(hoursAgo: 10)->create([
            'authorization_code' => 'AUTH_auto123',
        ]);

        Http::fake([
            'https://api.paystack.co/transaction/charge_authorization' => Http::response([
                'status' => true,
                'message' => 'Charge attempted',
                'data' => [
                    'status' => 'success',
                    'amount' => 40000,
                    'gateway_response' => 'Approved',
                    'paid_at' => now()->toIso8601String(),
                ],
            ]),
        ]);

        $this->actingAs($this->user)->postJson(route('api.v1.auto-pay.run'))->assertOk();
        $this->actingAs($this->user)->postJson(route('api.v1.auto-pay.run'))->assertOk();

        Http::assertSentCount(1);
        $this->assertSame(600.00, $customer->fresh()->balance());
        $this->assertSame(1, DirectDebitCharge::query()->where('customer_id', $customer->id)->count());
    }

    public function test_collect_direct_debit_console_command_runs_successfully(): void
    {
        $customer = Customer::factory()->withAutoPay(today()->day, 300)->create([
            'email' => 'scheduled@example.com',
        ]);
        Transaction::factory()->for($customer)->create(['type' => 'debt', 'amount' => 900]);
        DirectDebitMandate::factory()->for($customer)->active(hoursAgo: 10)->create();

        Http::fake([
            'https://api.paystack.co/transaction/charge_authorization' => Http::response([
                'status' => true,
                'message' => 'Queued',
                'data' => [
                    'status' => 'pending',
                    'gateway_response' => 'Queued for processing',
                ],
            ]),
        ]);

        $this->artisan('direct-debit:collect --queue')
            ->expectsOutputToContain('0 charged, 1 pending, 0 failed, 0 skipped.')
            ->assertSuccessful();

        $this->assertDatabaseHas('direct_debit_charges', [
            'customer_id' => $customer->id,
            'amount_kobo' => 30000,
            'status' => DebitChargeStatus::Pending->value,
        ]);
    }

    public function test_customer_show_api_exposes_pending_mandate_and_recent_charges(): void
    {
        $customer = Customer::factory()->create(['email' => 'pending@example.com']);
        $mandate = DirectDebitMandate::factory()->for($customer)->create([
            'status' => MandateStatus::Pending,
            'redirect_url' => 'https://checkout.paystack.com/pending123',
        ]);
        DirectDebitCharge::factory()->for($customer)->for($mandate, 'mandate')->create([
            'reference' => 'dd-pending-ui-1',
            'amount_kobo' => 25000,
            'status' => DebitChargeStatus::Pending,
        ]);

        $this->actingAs($this->user)
            ->getJson(route('api.v1.customers.show', $customer))
            ->assertOk()
            ->assertJsonPath('data.direct_debit_mandate.id', $mandate->id)
            ->assertJsonPath('data.direct_debit_mandate.status', 'pending')
            ->assertJsonPath('data.direct_debit_mandate.redirect_url', 'https://checkout.paystack.com/pending123')
            ->assertJsonCount(1, 'direct_debit_charges')
            ->assertJsonPath('direct_debit_charges.0.reference', 'dd-pending-ui-1')
            ->assertJsonPath('paystack.configured', true);
    }

    public function test_customer_show_api_hides_revoked_mandate_so_new_one_can_be_created(): void
    {
        $customer = Customer::factory()->create(['email' => 'revoked@example.com']);
        DirectDebitMandate::factory()->for($customer)->revoked()->create();

        $this->actingAs($this->user)
            ->getJson(route('api.v1.customers.show', $customer))
            ->assertOk()
            ->assertJsonPath('data.direct_debit_mandate', null);
    }

    public function test_verify_mandate_syncs_paystack_customer_and_authorization_ids(): void
    {
        $customer = Customer::factory()->create(['email' => 'sync@example.com']);
        $mandate = DirectDebitMandate::factory()->for($customer)->create([
            'reference' => 'ref_sync_ids',
            'status' => MandateStatus::Pending,
        ]);

        Http::fake([
            'https://api.paystack.co/customer/authorization/verify/ref_sync_ids' => Http::response([
                'status' => true,
                'message' => 'Authorization retrieved successfully',
                'data' => [
                    'authorization_code' => 'AUTH_sync99',
                    'authorization_id' => 987654321,
                    'mandate_id' => 54321,
                    'bank_code' => '058',
                    'bank_name' => 'Guaranty Trust Bank',
                    'account_number' => '0123456789',
                    'active' => false,
                    'customer' => [
                        'id' => 445566,
                        'customer_code' => 'CUS_sync99',
                        'email' => 'sync@example.com',
                    ],
                ],
            ]),
        ]);

        $this->actingAs($this->user)
            ->postJson(route('api.v1.customers.direct-debit.verify', [$customer, $mandate]))
            ->assertOk()
            ->assertJsonPath('mandate.status', 'created');

        $this->assertDatabaseHas('direct_debit_mandates', [
            'id' => $mandate->id,
            'paystack_authorization_id' => 987654321,
            'paystack_mandate_id' => 54321,
            'bank_code' => '058',
        ]);

        $this->assertDatabaseHas('customers', [
            'id' => $customer->id,
            'paystack_customer_id' => 445566,
            'paystack_customer_code' => 'CUS_sync99',
        ]);
    }

    public function test_connection_failure_is_handled_as_paystack_error_and_marks_charge_failed(): void
    {
        $customer = Customer::factory()->create(['email' => 'timeout@example.com']);
        Transaction::factory()->for($customer)->create(['type' => 'debt', 'amount' => 500]);
        $mandate = DirectDebitMandate::factory()->for($customer)->active(hoursAgo: 8)->create();

        Http::fake([
            'https://api.paystack.co/transaction/charge_authorization' => Http::failedConnection('Connection timed out'),
        ]);

        $this->actingAs($this->user)
            ->postJson(route('api.v1.customers.direct-debit.charge', [$customer, $mandate]), [
                'amount' => 200,
            ])
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Could not reach Paystack. Please check your connection and try again.');

        $this->assertDatabaseHas('direct_debit_charges', [
            'customer_id' => $customer->id,
            'status' => DebitChargeStatus::Failed->value,
        ]);
    }

    private function postSignedWebhook(string $rawPayload): TestResponse
    {
        $signature = hash_hmac('sha512', $rawPayload, (string) config('services.paystack.webhook_secret'));

        return $this->call(
            'POST',
            route('webhooks.paystack'),
            [],
            [],
            [],
            [
                'HTTP_X_PAYSTACK_SIGNATURE' => $signature,
                'CONTENT_TYPE' => 'application/json',
            ],
            $rawPayload,
        );
    }
}
