<?php

namespace Tests\Feature;

use App\MandateStatus;
use App\Models\Customer;
use App\Models\FinancialRecord;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class OrganizationOnboardingTest extends TestCase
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
        Storage::fake('local');

        $this->user = User::factory()->create();
    }

    public function test_organization_can_be_onboarded_with_direct_debit_and_financial_statement(): void
    {
        Http::fake([
            'https://api.paystack.co/customer/authorization/initialize' => Http::response([
                'status' => true,
                'message' => 'Authorization initialized',
                'data' => [
                    'redirect_url' => 'https://checkout.paystack.com/org-onboard-1',
                    'access_code' => 'org-onboard-1',
                    'reference' => 'ref_org_onboard_1',
                ],
            ]),
        ]);

        $statement = UploadedFile::fake()->create('kora-bank-statement.csv', 120, 'text/csv');

        $response = $this->actingAs($this->user)
            ->withHeaders(['Accept' => 'application/json'])
            ->post(route('api.v1.customers.store'), [
                'name' => 'Kora Logistics Ltd',
                'registration_number' => 'RC-1849201',
                'industry' => 'Logistics & Supply Chain',
                'contact_person' => 'Chidinma Okafor (CFO)',
                'email' => 'treasury@koralogistics.ng',
                'phone' => '+234 809 412 8810',
                'credit_limit' => 15000000,
                'address_street' => '14 Adeola Odeku Street',
                'address_city' => 'Victoria Island',
                'address_state' => 'Lagos',
                'auto_pay_enabled' => 1,
                'auto_pay_day' => 25,
                'auto_pay_amount' => 1250000,
                'initialize_direct_debit' => 1,
                'direct_debit_mode' => 'account',
                'bank_code' => '058',
                'account_number' => '0241890452',
                'financial_record' => $statement,
                'financial_document_type' => 'bank_statement',
                'financial_period_label' => 'Jun – Nov 2026',
            ]);

        $organization = Customer::query()->where('name', 'Kora Logistics Ltd')->firstOrFail();

        $response
            ->assertCreated()
            ->assertJsonPath('data.id', $organization->id)
            ->assertJsonPath('direct_debit_redirect_url', 'https://checkout.paystack.com/org-onboard-1')
            ->assertJsonPath('data.financial_records_count', 1);

        $this->assertDatabaseHas('customers', [
            'id' => $organization->id,
            'registration_number' => 'RC-1849201',
            'industry' => 'Logistics & Supply Chain',
            'contact_person' => 'Chidinma Okafor (CFO)',
            'credit_limit' => 15000000,
        ]);

        $this->assertDatabaseHas('direct_debit_mandates', [
            'customer_id' => $organization->id,
            'reference' => 'ref_org_onboard_1',
            'status' => MandateStatus::Pending->value,
            'bank_code' => '058',
            'account_number' => '0241890452',
        ]);

        $record = FinancialRecord::query()->where('customer_id', $organization->id)->firstOrFail();
        $this->assertSame('kora-bank-statement.csv', $record->original_name);
        $this->assertSame('bank_statement', $record->document_type);
        $this->assertSame('pending_assessment', $record->status);
        Storage::disk('local')->assertExists($record->storage_path);

        Http::assertSent(function (HttpRequest $request): bool {
            return $request->url() === 'https://api.paystack.co/customer/authorization/initialize'
                && $request['email'] === 'treasury@koralogistics.ng'
                && $request['account']['bank_code'] === '058'
                && $request['account']['number'] === '0241890452'
                && $request['use_hosted_url'] === false;
        });
    }

    public function test_financial_records_can_be_uploaded_and_deleted_with_scope_enforcement(): void
    {
        $orgA = Customer::factory()->create(['name' => 'Meridian Agro Plc']);
        $orgB = Customer::factory()->create(['name' => 'Apex BuildCo']);

        $file = UploadedFile::fake()->create('audited-2025.pdf', 300, 'application/pdf');

        $this->actingAs($this->user)
            ->withHeaders(['Accept' => 'application/json'])
            ->post(route('api.v1.customers.financial-records.store', $orgA), [
                'file' => $file,
                'document_type' => 'audited_financials',
                'period_label' => 'FY 2025',
            ])
            ->assertCreated()
            ->assertJsonPath('data.original_name', 'audited-2025.pdf');

        $record = FinancialRecord::query()->where('customer_id', $orgA->id)->firstOrFail();
        Storage::disk('local')->assertExists($record->storage_path);

        $this->actingAs($this->user)
            ->deleteJson(route('api.v1.customers.financial-records.destroy', [$orgB, $record]))
            ->assertNotFound();

        $this->actingAs($this->user)
            ->deleteJson(route('api.v1.customers.financial-records.destroy', [$orgA, $record]))
            ->assertOk();

        $this->assertDatabaseMissing('financial_records', ['id' => $record->id]);
        Storage::disk('local')->assertMissing($record->storage_path);
    }

    public function test_financial_record_upload_rejects_unsupported_file_types(): void
    {
        $org = Customer::factory()->create();
        $badFile = UploadedFile::fake()->create('script.exe', 10, 'application/x-msdownload');

        $this->actingAs($this->user)
            ->withHeaders(['Accept' => 'application/json'])
            ->post(route('api.v1.customers.financial-records.store', $org), [
                'file' => $badFile,
                'document_type' => 'bank_statement',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['file']);
    }

    public function test_transactions_index_and_risk_hub_api_return_expected_data(): void
    {
        $org = Customer::factory()->create(['name' => 'Helios Energy Ltd', 'credit_limit' => 10000000]);
        Transaction::factory()->for($org)->create(['type' => 'debt', 'amount' => 4500000]);
        FinancialRecord::factory()->for($org)->create(['original_name' => 'helios-6mo.pdf']);

        $this->actingAs($this->user)
            ->getJson(route('api.v1.transactions.index'))
            ->assertOk()
            ->assertJsonPath('totals.disbursed', 4500000)
            ->assertJsonCount(1, 'data');

        $this->actingAs($this->user)
            ->getJson(route('api.v1.risk.index'))
            ->assertOk()
            ->assertJsonPath('summary.total_organizations', 1)
            ->assertJsonPath('summary.with_financials', 1)
            ->assertJsonPath('summary.coverage_pct', 100)
            ->assertJsonCount(1, 'recent_records');
    }

    public function test_dashboard_api_exposes_portfolio_metrics_and_actionable_alerts(): void
    {
        $org = Customer::factory()->withAutoPay(today()->day, 500000)->create([
            'name' => 'Vanguard MedTech',
            'credit_limit' => 8000000,
        ]);
        Transaction::factory()->for($org)->create(['type' => 'debt', 'amount' => 3000000]);
        Transaction::factory()->payment()->for($org)->create(['amount' => 1000000]);

        $this->actingAs($this->user)
            ->getJson(route('api.v1.dashboard'))
            ->assertOk()
            ->assertJsonPath('totals.owed', 2000000)
            ->assertJsonPath('portfolio.organization_count', 1)
            ->assertJsonPath('portfolio.active_borrowers', 1)
            ->assertJsonPath('portfolio.recovery_rate', 33)
            ->assertJsonPath('nav_context.organizations_count', 1)
            ->assertJsonStructure(['nav_context' => ['alerts']]);
    }
}
