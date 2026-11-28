<?php

namespace App\Services\Paystack;

use App\DebitChargeStatus;
use App\Exceptions\Paystack\PaystackException;
use App\MandateStatus;
use App\Models\Customer;
use App\Models\DirectDebitCharge;
use App\Models\DirectDebitMandate;
use App\Models\Transaction;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class DirectDebitService
{
    public function __construct(public readonly PaystackClient $paystack) {}

    /**
     * Initialize a Paystack Direct Debit mandate for a customer and persist the pending record.
     *
     * @param  array{number: string, bank_code: string}|null  $account
     * @param  array{street: string, city: string, state: string}|null  $address
     */
    public function initializeMandate(
        Customer $customer,
        ?array $account = null,
        ?array $address = null,
        ?string $callbackUrl = null,
        bool $useHostedUrl = true,
    ): DirectDebitMandate {
        if (! filled($customer->email)) {
            throw new PaystackException('Customer must have an email address before initializing Direct Debit.');
        }

        if ($address === null && filled($customer->address_street) && filled($customer->address_city) && filled($customer->address_state)) {
            $address = [
                'street' => (string) $customer->address_street,
                'city' => (string) $customer->address_city,
                'state' => (string) $customer->address_state,
            ];
        }

        $data = $this->paystack->initializeDirectDebitAuthorization(
            email: (string) $customer->email,
            callbackUrl: $callbackUrl,
            account: $account,
            address: $address,
            useHostedUrl: $useHostedUrl,
        );

        $reference = (string) ($data['reference'] ?? '');

        if ($reference === '') {
            throw new PaystackException('Paystack did not return a mandate reference.', payload: $data);
        }

        return $customer->directDebitMandates()->create([
            'reference' => $reference,
            'access_code' => $data['access_code'] ?? null,
            'redirect_url' => $data['redirect_url'] ?? null,
            'status' => MandateStatus::Pending,
            'bank_code' => $account['bank_code'] ?? null,
            'account_number' => $account['number'] ?? null,
            'meta' => $data,
        ]);
    }

    /**
     * Poll Paystack to verify and sync a mandate's latest authorization state.
     */
    public function verifyMandate(DirectDebitMandate $mandate): DirectDebitMandate
    {
        $data = $this->paystack->verifyAuthorization($mandate->reference);

        $isActive = (bool) ($data['active'] ?? false);
        $authorizationCode = $data['authorization_code'] ?? $mandate->authorization_code;

        $status = match (true) {
            $isActive && filled($authorizationCode) => MandateStatus::Active,
            filled($authorizationCode) => MandateStatus::Created,
            default => MandateStatus::Pending,
        };

        $mandate->fill([
            'status' => $status,
            'authorization_code' => $authorizationCode,
            'paystack_authorization_id' => isset($data['authorization_id']) ? (int) $data['authorization_id'] : $mandate->paystack_authorization_id,
            'paystack_mandate_id' => isset($data['mandate_id']) ? (int) $data['mandate_id'] : $mandate->paystack_mandate_id,
            'bank_code' => $data['bank_code'] ?? $mandate->bank_code,
            'bank_name' => $data['bank_name'] ?? $data['bank'] ?? $mandate->bank_name,
            'account_number' => $data['account_number'] ?? $mandate->account_number,
            'authorized_at' => $status === MandateStatus::Active ? ($mandate->authorized_at ?? now()) : $mandate->authorized_at,
            'last_error' => null,
            'meta' => $data,
        ])->save();

        $customerUpdates = [];
        $customerCode = $data['customer']['code'] ?? $data['customer']['customer_code'] ?? null;
        $paystackCustomerId = isset($data['customer']['id']) ? (int) $data['customer']['id'] : null;

        if (is_string($customerCode) && $customerCode !== '' && $mandate->customer->paystack_customer_code !== $customerCode) {
            $customerUpdates['paystack_customer_code'] = $customerCode;
        }

        if ($paystackCustomerId !== null && $mandate->customer->paystack_customer_id !== $paystackCustomerId) {
            $customerUpdates['paystack_customer_id'] = $paystackCustomerId;
        }

        if ($customerUpdates !== []) {
            $mandate->customer->update($customerUpdates);
        }

        return $mandate->refresh();
    }

    /**
     * Deactivate an authorization code with Paystack and mark the local mandate revoked.
     */
    public function deactivateMandate(DirectDebitMandate $mandate): DirectDebitMandate
    {
        if (! filled($mandate->authorization_code)) {
            throw new PaystackException('Cannot deactivate a mandate without an authorization code.');
        }

        $this->paystack->deactivateAuthorization((string) $mandate->authorization_code);

        $mandate->update([
            'status' => MandateStatus::Revoked,
            'revoked_at' => now(),
        ]);

        return $mandate->refresh();
    }

    /**
     * Retry the activation charge on a pending mandate.
     *
     * @return array<string, mixed>
     */
    public function triggerActivationCharge(DirectDebitMandate $mandate): array
    {
        $customer = $mandate->customer;

        if ($customer->paystack_customer_id === null) {
            throw new PaystackException('Customer does not have a Paystack customer ID yet.');
        }

        if ($mandate->paystack_authorization_id !== null) {
            return $this->paystack->triggerCustomerActivationCharge(
                $customer->paystack_customer_id,
                $mandate->paystack_authorization_id,
            );
        }

        return $this->paystack->triggerActivationCharge([$customer->paystack_customer_id]);
    }

    /**
     * Charge a customer's active Direct Debit mandate for a specified amount in major currency units (e.g. NGN).
     */
    public function chargeMandate(
        DirectDebitMandate $mandate,
        float $amountMajor,
        ?string $billingPeriod = null,
        bool $queue = false,
        bool $enforceCooldown = true,
    ): DirectDebitCharge {
        $customer = $mandate->customer;

        if (! filled($customer->email)) {
            throw new PaystackException('Customer must have an email address to charge Direct Debit.');
        }

        if (! $mandate->isActive()) {
            throw new PaystackException('Direct Debit mandate is not active.');
        }

        if ($enforceCooldown && ! $mandate->isReadyToCharge()) {
            throw new PaystackException(
                'Paystack requires waiting '.DirectDebitMandate::FIRST_CHARGE_COOLDOWN_HOURS.' hours after mandate approval before the first debit.'
            );
        }

        $balance = $customer->balance();
        $amountMajor = round($amountMajor, 2);

        if ($amountMajor <= 0) {
            throw new PaystackException('Charge amount must be greater than zero.');
        }

        if ($amountMajor > $balance) {
            throw new PaystackException('Charge amount exceeds the customer outstanding balance.');
        }

        $amountKobo = (int) round($amountMajor * 100);
        $currency = (string) config('services.paystack.currency', 'NGN');
        $reference = 'dd-'.$customer->id.'-'.Str::lower(Str::random(14));

        $charge = DirectDebitCharge::query()->create([
            'customer_id' => $customer->id,
            'direct_debit_mandate_id' => $mandate->id,
            'reference' => $reference,
            'amount_kobo' => $amountKobo,
            'currency' => $currency,
            'status' => DebitChargeStatus::Pending,
            'billing_period' => $billingPeriod,
        ]);

        try {
            $responseData = $this->paystack->chargeAuthorization(
                email: (string) $customer->email,
                amountKobo: $amountKobo,
                authorizationCode: (string) $mandate->authorization_code,
                reference: $reference,
                currency: $currency,
                metadata: [
                    'customer_id' => $customer->id,
                    'direct_debit_mandate_id' => $mandate->id,
                    'direct_debit_charge_id' => $charge->id,
                    'billing_period' => $billingPeriod,
                ],
                queue: $queue,
            );
        } catch (PaystackException $exception) {
            $charge->update([
                'status' => DebitChargeStatus::Failed,
                'gateway_response' => $exception->getMessage(),
                'meta' => $exception->payload,
            ]);

            throw $exception;
        }

        $gatewayStatus = strtolower((string) ($responseData['status'] ?? 'pending'));

        if ($gatewayStatus === 'success') {
            return $this->settleSuccessfulCharge($charge, $responseData);
        }

        if (in_array($gatewayStatus, ['failed', 'abandoned', 'reversed'], true)) {
            $charge->update([
                'status' => $gatewayStatus === 'reversed' ? DebitChargeStatus::Reversed : DebitChargeStatus::Failed,
                'gateway_response' => $responseData['gateway_response'] ?? $responseData['message'] ?? null,
                'meta' => $responseData,
            ]);

            return $charge->refresh();
        }

        $charge->update([
            'status' => DebitChargeStatus::Pending,
            'gateway_response' => $responseData['gateway_response'] ?? $responseData['message'] ?? null,
            'meta' => $responseData,
        ]);

        return $charge->refresh();
    }

    /**
     * Verify a pending Direct Debit charge server-side with Paystack and settle if successful.
     */
    public function verifyCharge(DirectDebitCharge $charge): DirectDebitCharge
    {
        $data = $this->paystack->verifyTransaction($charge->reference);
        $gatewayStatus = strtolower((string) ($data['status'] ?? 'pending'));

        if ($gatewayStatus === 'success') {
            return $this->settleSuccessfulCharge($charge, $data);
        }

        if (in_array($gatewayStatus, ['failed', 'abandoned', 'reversed'], true)) {
            $charge->update([
                'status' => $gatewayStatus === 'reversed' ? DebitChargeStatus::Reversed : DebitChargeStatus::Failed,
                'gateway_response' => $data['gateway_response'] ?? $data['message'] ?? null,
                'meta' => $data,
            ]);
        }

        return $charge->refresh();
    }

    /**
     * Idempotently mark a Direct Debit charge as successful and record its ledger payment transaction.
     *
     * @param  array<string, mixed>  $gatewayData
     */
    public function settleSuccessfulCharge(DirectDebitCharge $charge, array $gatewayData): DirectDebitCharge
    {
        return DB::transaction(function () use ($charge, $gatewayData): DirectDebitCharge {
            /** @var DirectDebitCharge $locked */
            $locked = DirectDebitCharge::query()->lockForUpdate()->findOrFail($charge->id);

            $paidAt = isset($gatewayData['paid_at']) && is_string($gatewayData['paid_at'])
                ? Carbon::parse($gatewayData['paid_at'])
                : ($locked->paid_at ?? now());

            $reportedAmountKobo = isset($gatewayData['amount']) ? (int) $gatewayData['amount'] : $locked->amount_kobo;
            $effectiveAmountKobo = $reportedAmountKobo > 0 ? $reportedAmountKobo : $locked->amount_kobo;

            if ($locked->transaction_id === null) {
                $transaction = Transaction::query()->firstOrCreate(
                    ['reference' => $locked->reference],
                    [
                        'customer_id' => $locked->customer_id,
                        'type' => 'payment',
                        'amount' => round($effectiveAmountKobo / 100, 2),
                        'description' => 'Direct debit payment',
                        'transaction_date' => $paidAt->toDateString(),
                    ],
                );

                $locked->transaction_id = $transaction->id;
            }

            $locked->fill([
                'amount_kobo' => $effectiveAmountKobo,
                'status' => DebitChargeStatus::Success,
                'gateway_response' => $gatewayData['gateway_response'] ?? $locked->gateway_response ?? 'Approved',
                'paid_at' => $paidAt,
                'meta' => $gatewayData,
            ])->save();

            return $locked->refresh();
        });
    }

    /**
     * Handle verified Paystack webhook events for Direct Debit mandates and charges.
     *
     * @param  array<string, mixed>  $payload
     */
    public function handleWebhook(array $payload): void
    {
        $event = (string) ($payload['event'] ?? '');
        $data = is_array($payload['data'] ?? null) ? $payload['data'] : [];

        match ($event) {
            'direct_debit.authorization.created' => $this->syncMandateFromWebhook($data, MandateStatus::Created),
            'direct_debit.authorization.active' => $this->syncMandateFromWebhook($data, MandateStatus::Active),
            'charge.success' => $this->handleChargeSuccessWebhook($data),
            'charge.failed' => $this->handleChargeFailedWebhook($data),
            default => null,
        };
    }

    /**
     * Collect automatic Direct Debit payments for all due customers with active, ready mandates.
     *
     * @return array{charged: int, pending: int, failed: int, skipped: int}
     */
    public function collectDueAutomaticPayments(bool $queue = false): array
    {
        $billingPeriod = today()->format('Y-m');
        $summary = [
            'charged' => 0,
            'pending' => 0,
            'failed' => 0,
            'skipped' => 0,
        ];

        Customer::query()
            ->where('auto_pay_enabled', true)
            ->whereNotNull('auto_pay_day')
            ->where('auto_pay_day', '<=', today()->day)
            ->whereNotNull('email')
            ->withBalances()
            ->with('activeDirectDebitMandate')
            ->orderBy('name')
            ->each(function (Customer $customer) use ($billingPeriod, $queue, &$summary): void {
                $mandate = $customer->activeDirectDebitMandate;

                if ($mandate === null || ! $mandate->isReadyToCharge() || $customer->balance() <= 0) {
                    $summary['skipped']++;

                    return;
                }

                $alreadyCollectedForPeriod = $customer->directDebitCharges()
                    ->where('billing_period', $billingPeriod)
                    ->whereIn('status', [DebitChargeStatus::Pending->value, DebitChargeStatus::Success->value])
                    ->exists();

                if ($alreadyCollectedForPeriod) {
                    $summary['skipped']++;

                    return;
                }

                $amount = $customer->auto_pay_amount
                    ? min((float) $customer->auto_pay_amount, $customer->balance())
                    : $customer->balance();

                try {
                    $charge = $this->chargeMandate(
                        mandate: $mandate,
                        amountMajor: $amount,
                        billingPeriod: $billingPeriod,
                        queue: $queue,
                    );

                    if ($charge->status === DebitChargeStatus::Success) {
                        $summary['charged']++;
                    } elseif ($charge->status === DebitChargeStatus::Pending) {
                        $summary['pending']++;
                    } else {
                        $summary['failed']++;
                    }
                } catch (PaystackException) {
                    $summary['failed']++;
                }
            });

        return $summary;
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function syncMandateFromWebhook(array $data, MandateStatus $targetStatus): void
    {
        $reference = is_string($data['reference'] ?? null) ? $data['reference'] : null;
        $authorizationCode = is_string($data['authorization_code'] ?? null) ? $data['authorization_code'] : null;
        $customerEmail = is_string($data['customer']['email'] ?? null) ? $data['customer']['email'] : null;
        $customerCode = is_string($data['customer']['customer_code'] ?? null)
            ? $data['customer']['customer_code']
            : (is_string($data['customer']['code'] ?? null) ? $data['customer']['code'] : null);
        $paystackCustomerId = isset($data['customer']['id']) ? (int) $data['customer']['id'] : null;

        $mandate = null;

        if ($reference !== null) {
            $mandate = DirectDebitMandate::query()->where('reference', $reference)->first();
        }

        if ($mandate === null && $authorizationCode !== null) {
            $mandate = DirectDebitMandate::query()->where('authorization_code', $authorizationCode)->first();
        }

        if ($mandate === null && $customerEmail !== null) {
            $customer = Customer::query()->where('email', $customerEmail)->first();

            if ($customer !== null) {
                $mandate = $customer->directDebitMandates()
                    ->whereIn('status', [MandateStatus::Pending->value, MandateStatus::Created->value])
                    ->latest('id')
                    ->first();
            }
        }

        if ($mandate === null) {
            return;
        }

        $resolvedStatus = $mandate->status === MandateStatus::Active && $targetStatus === MandateStatus::Created
            ? MandateStatus::Active
            : $targetStatus;

        $mandate->fill([
            'status' => $resolvedStatus,
            'authorization_code' => $authorizationCode ?? $mandate->authorization_code,
            'paystack_authorization_id' => isset($data['authorization_id']) ? (int) $data['authorization_id'] : $mandate->paystack_authorization_id,
            'paystack_mandate_id' => isset($data['mandate_id']) ? (int) $data['mandate_id'] : $mandate->paystack_mandate_id,
            'bank_code' => $data['bank_code'] ?? $mandate->bank_code,
            'bank_name' => $data['bank_name'] ?? $data['bank'] ?? $mandate->bank_name,
            'account_number' => $data['account_number'] ?? $mandate->account_number,
            'authorized_at' => $resolvedStatus === MandateStatus::Active
                ? (isset($data['authorized_at']) && is_string($data['authorized_at'])
                    ? Carbon::parse($data['authorized_at'])
                    : ($mandate->authorized_at ?? now()))
                : $mandate->authorized_at,
            'meta' => $data,
        ])->save();

        $customerUpdates = [];

        if ($paystackCustomerId !== null && $mandate->customer->paystack_customer_id !== $paystackCustomerId) {
            $customerUpdates['paystack_customer_id'] = $paystackCustomerId;
        }

        if ($customerCode !== null && $mandate->customer->paystack_customer_code !== $customerCode) {
            $customerUpdates['paystack_customer_code'] = $customerCode;
        }

        if ($customerUpdates !== []) {
            $mandate->customer->update($customerUpdates);
        }
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function handleChargeSuccessWebhook(array $data): void
    {
        $reference = is_string($data['reference'] ?? null) ? $data['reference'] : null;

        if ($reference === null) {
            return;
        }

        $charge = DirectDebitCharge::query()->where('reference', $reference)->first();

        if ($charge === null) {
            return;
        }

        $verified = $this->paystack->verifyTransaction($reference);

        if (strtolower((string) ($verified['status'] ?? '')) !== 'success') {
            return;
        }

        $this->settleSuccessfulCharge($charge, $verified);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function handleChargeFailedWebhook(array $data): void
    {
        $reference = is_string($data['reference'] ?? null) ? $data['reference'] : null;

        if ($reference === null) {
            return;
        }

        $charge = DirectDebitCharge::query()->where('reference', $reference)->first();

        if ($charge === null || $charge->status === DebitChargeStatus::Success) {
            return;
        }

        $charge->update([
            'status' => DebitChargeStatus::Failed,
            'gateway_response' => $data['gateway_response'] ?? $data['message'] ?? 'Charge failed',
            'meta' => $data,
        ]);
    }
}
