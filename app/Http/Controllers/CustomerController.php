<?php

namespace App\Http\Controllers;

use App\Exceptions\Paystack\PaystackException;
use App\Http\Resources\CustomerResource;
use App\Http\Resources\DirectDebitChargeResource;
use App\Http\Resources\FinancialRecordResource;
use App\Http\Resources\TransactionResource;
use App\Models\Customer;
use App\Services\Paystack\DirectDebitService;
use App\Services\Paystack\PaystackClient;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CustomerController extends Controller
{
    public function __construct(
        private readonly DirectDebitService $directDebit,
        private readonly PaystackClient $paystack,
    ) {}

    /**
     * List every onboarded organization with its active loan balance and readiness status.
     */
    public function index(Request $request): JsonResponse
    {
        $customers = Customer::query()
            ->withBalances()
            ->withCount('financialRecords')
            ->with(['activeDirectDebitMandate', 'latestDirectDebitMandate'])
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => CustomerResource::collection($customers)->resolve($request),
        ]);
    }

    /**
     * Onboard a new organization, optionally initializing Paystack Direct Debit and storing financial records.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $this->validateCustomer($request, includeOnboarding: true);

        $customerData = collect($data)
            ->only([
                'name',
                'registration_number',
                'industry',
                'contact_person',
                'email',
                'phone',
                'address_street',
                'address_city',
                'address_state',
                'auto_pay_day',
                'auto_pay_amount',
                'credit_limit',
            ])
            ->all();

        $customerData['auto_pay_enabled'] = $request->boolean('auto_pay_enabled');

        $customer = Customer::query()->create($customerData);

        if ($request->hasFile('financial_record')) {
            $uploadedFile = $request->file('financial_record');
            $storagePath = $uploadedFile->store("financial-records/{$customer->id}", 'local');

            $customer->financialRecords()->create([
                'document_type' => $data['financial_document_type'] ?? 'bank_statement',
                'original_name' => $uploadedFile->getClientOriginalName(),
                'storage_path' => $storagePath,
                'mime_type' => $uploadedFile->getClientMimeType(),
                'size_bytes' => $uploadedFile->getSize() ?: 0,
                'period_label' => $data['financial_period_label'] ?? null,
                'status' => 'pending_assessment',
                'notes' => $data['financial_notes'] ?? null,
            ]);
        }

        $redirectUrl = null;
        $warnings = [];
        $message = 'Organization onboarded.';

        if ($request->boolean('initialize_direct_debit')) {
            if (! $this->paystack->isConfigured()) {
                $warnings[] = 'Paystack is not configured yet. Add PAYSTACK_SECRET_KEY to initialize Direct Debit.';
            } else {
                $mode = (string) ($data['direct_debit_mode'] ?? 'hosted');
                $useHostedUrl = $mode !== 'account';
                $account = null;
                $address = null;

                if (! $useHostedUrl && filled($data['bank_code'] ?? null) && filled($data['account_number'] ?? null)) {
                    $account = [
                        'bank_code' => (string) $data['bank_code'],
                        'number' => (string) $data['account_number'],
                    ];

                    if (filled($customer->address_street) && filled($customer->address_city) && filled($customer->address_state)) {
                        $address = [
                            'street' => (string) $customer->address_street,
                            'city' => (string) $customer->address_city,
                            'state' => (string) $customer->address_state,
                        ];
                    }
                }

                try {
                    $mandate = $this->directDebit->initializeMandate(
                        customer: $customer,
                        account: $account,
                        address: $address,
                        callbackUrl: route('customers.direct-debit.callback', $customer),
                        useHostedUrl: $useHostedUrl,
                    );

                    $redirectUrl = $mandate->redirect_url;
                    $message = 'Organization onboarded and Paystack Direct Debit mandate initialized.';
                } catch (PaystackException $exception) {
                    $warnings[] = $exception->getMessage();
                }
            }
        }

        $hydrated = Customer::query()
            ->withBalances()
            ->withCount('financialRecords')
            ->with(['activeDirectDebitMandate', 'latestDirectDebitMandate'])
            ->findOrFail($customer->id);

        return response()->json([
            'message' => $message,
            'data' => (new CustomerResource($hydrated))->resolve($request),
            'direct_debit_redirect_url' => $redirectUrl,
            'warnings' => $warnings,
        ], 201);
    }

    /**
     * One organization's profile, Paystack Direct Debit mandate, financial records, and loan ledger.
     */
    public function show(Request $request, Customer $customer): JsonResponse
    {
        $hydrated = Customer::query()
            ->withBalances()
            ->withCount('financialRecords')
            ->with(['activeDirectDebitMandate', 'latestDirectDebitMandate'])
            ->findOrFail($customer->id);

        $transactions = $hydrated->transactions()
            ->with('customer:id,name,industry')
            ->latest('id')
            ->paginate(10);

        $directDebitCharges = $hydrated->directDebitCharges()
            ->take(10)
            ->get();

        $financialRecords = $hydrated->financialRecords()
            ->take(20)
            ->get();

        return response()->json([
            'data' => (new CustomerResource($hydrated))->resolve($request),
            'transactions' => [
                'data' => TransactionResource::collection($transactions->getCollection())->resolve($request),
                'meta' => [
                    'current_page' => $transactions->currentPage(),
                    'last_page' => $transactions->lastPage(),
                    'per_page' => $transactions->perPage(),
                    'total' => $transactions->total(),
                ],
            ],
            'direct_debit_charges' => DirectDebitChargeResource::collection($directDebitCharges)->resolve($request),
            'financial_records' => FinancialRecordResource::collection($financialRecords)->resolve($request),
            'paystack' => [
                'configured' => $this->paystack->isConfigured(),
            ],
        ]);
    }

    /**
     * Save updated organization details and repayment schedule.
     */
    public function update(Request $request, Customer $customer): JsonResponse
    {
        $data = $this->validateCustomer($request);
        $data['auto_pay_enabled'] = $request->boolean('auto_pay_enabled');

        $customer->update($data);

        $hydrated = Customer::query()
            ->withBalances()
            ->withCount('financialRecords')
            ->with(['activeDirectDebitMandate', 'latestDirectDebitMandate'])
            ->findOrFail($customer->id);

        return response()->json([
            'message' => 'Organization updated.',
            'data' => (new CustomerResource($hydrated))->resolve($request),
        ]);
    }

    /**
     * Remove an organization and all associated loan ledger & mandate records.
     */
    public function destroy(Customer $customer): JsonResponse
    {
        $customer->delete();

        return response()->json([
            'message' => 'Organization removed.',
        ]);
    }

    /**
     * Shared validation rules for onboarding, create, and edit.
     *
     * @return array<string, mixed>
     */
    private function validateCustomer(Request $request, bool $includeOnboarding = false): array
    {
        $rules = [
            'name' => ['required', 'string', 'max:255'],
            'registration_number' => ['nullable', 'string', 'max:64'],
            'industry' => ['nullable', 'string', 'max:120'],
            'contact_person' => ['nullable', 'string', 'max:150'],
            'email' => ['nullable', 'string', 'email', 'max:255', 'required_if:initialize_direct_debit,1', 'required_if:initialize_direct_debit,true'],
            'phone' => ['nullable', 'string', 'max:50'],
            'address_street' => ['nullable', 'string', 'max:255'],
            'address_city' => ['nullable', 'string', 'max:120'],
            'address_state' => ['nullable', 'string', 'max:120'],
            'auto_pay_enabled' => ['nullable', 'boolean'],
            'auto_pay_day' => ['nullable', 'integer', 'min:1', 'max:28', 'required_if:auto_pay_enabled,1', 'required_if:auto_pay_enabled,true'],
            'auto_pay_amount' => ['nullable', 'numeric', 'min:0.01', 'max:999999999'],
            'credit_limit' => ['nullable', 'numeric', 'min:0.01', 'max:9999999999'],
        ];

        if ($includeOnboarding) {
            $rules = [
                ...$rules,
                'initialize_direct_debit' => ['nullable', 'boolean'],
                'direct_debit_mode' => ['nullable', 'in:hosted,account'],
                'bank_code' => ['nullable', 'string', 'max:20', 'required_if:direct_debit_mode,account'],
                'account_number' => ['nullable', 'string', 'max:20', 'required_if:direct_debit_mode,account'],
                'financial_record' => ['nullable', 'file', 'mimes:pdf,csv,txt,xls,xlsx', 'max:15360'],
                'financial_document_type' => ['nullable', 'in:bank_statement,audited_financials,cashflow_statement,tax_clearance,other'],
                'financial_period_label' => ['nullable', 'string', 'max:100'],
                'financial_notes' => ['nullable', 'string', 'max:500'],
            ];
        }

        return $request->validate($rules);
    }
}
