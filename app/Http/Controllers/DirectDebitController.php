<?php

namespace App\Http\Controllers;

use App\DebitChargeStatus;
use App\Exceptions\Paystack\PaystackException;
use App\Http\Resources\DirectDebitChargeResource;
use App\Http\Resources\DirectDebitMandateResource;
use App\Models\Customer;
use App\Models\DirectDebitCharge;
use App\Models\DirectDebitMandate;
use App\Services\Paystack\DirectDebitService;
use App\Services\Paystack\PaystackClient;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class DirectDebitController extends Controller
{
    public function __construct(
        private readonly DirectDebitService $directDebit,
        private readonly PaystackClient $paystack,
    ) {}

    /**
     * Return Nigerian banks enabled for Paystack Direct Debit.
     */
    public function banks(): JsonResponse
    {
        try {
            $banks = $this->paystack->listDirectDebitBanks();
        } catch (PaystackException $exception) {
            return response()->json([
                'message' => $exception->getMessage(),
            ], $exception->statusCode >= 400 ? $exception->statusCode : 502);
        }

        return response()->json(['banks' => $banks]);
    }

    /**
     * Initialize a Paystack Direct Debit mandate for a customer.
     */
    public function initialize(Request $request, Customer $customer): JsonResponse
    {
        $data = $request->validate([
            'use_hosted_url' => ['sometimes', 'boolean'],
            'callback_url' => ['nullable', 'url', 'max:2048'],
            'account' => ['nullable', 'array', 'required_if:use_hosted_url,false'],
            'account.number' => ['required_with:account', 'string', 'max:20'],
            'account.bank_code' => ['required_with:account', 'string', 'max:20'],
            'address' => ['nullable', 'array', 'required_if:use_hosted_url,false'],
            'address.street' => ['required_with:address', 'string', 'max:255'],
            'address.city' => ['required_with:address', 'string', 'max:120'],
            'address.state' => ['required_with:address', 'string', 'max:120'],
        ]);

        $useHostedUrl = $request->has('use_hosted_url') ? $request->boolean('use_hosted_url') : true;
        $callbackUrl = $data['callback_url'] ?? route('customers.direct-debit.callback', $customer);

        try {
            $mandate = $this->directDebit->initializeMandate(
                customer: $customer,
                account: $data['account'] ?? null,
                address: $data['address'] ?? null,
                callbackUrl: $callbackUrl,
                useHostedUrl: $useHostedUrl,
            );
        } catch (PaystackException $exception) {
            return response()->json(['message' => $exception->getMessage()], 422);
        }

        return response()->json([
            'message' => 'Direct debit authorization initialized.',
            'mandate' => (new DirectDebitMandateResource($mandate))->resolve($request),
            'redirect_url' => $mandate->redirect_url,
        ], 201);
    }

    /**
     * Paystack redirects the customer's browser here after completing hosted mandate approval.
     */
    public function callback(Request $request, Customer $customer): RedirectResponse
    {
        $reference = $request->string('reference')->toString();

        $mandate = $reference !== ''
            ? $customer->directDebitMandates()->where('reference', $reference)->first()
            : $customer->directDebitMandates()->latest('id')->first();

        if ($mandate === null) {
            return redirect("/customers/{$customer->id}?dd_callback=not_found");
        }

        try {
            $mandate = $this->directDebit->verifyMandate($mandate);
        } catch (PaystackException) {
            return redirect("/customers/{$customer->id}?dd_callback=error");
        }

        $status = $mandate->isActive() ? 'active' : 'pending';

        return redirect("/customers/{$customer->id}?dd_callback={$status}");
    }

    /**
     * Poll Paystack for the current status of a customer's mandate.
     */
    public function verify(Request $request, Customer $customer, DirectDebitMandate $directDebitMandate): JsonResponse
    {
        try {
            $directDebitMandate = $this->directDebit->verifyMandate($directDebitMandate);
        } catch (PaystackException $exception) {
            return response()->json(['message' => $exception->getMessage()], 422);
        }

        return response()->json([
            'message' => "Mandate status: {$directDebitMandate->status->value}.",
            'mandate' => (new DirectDebitMandateResource($directDebitMandate))->resolve($request),
        ]);
    }

    /**
     * Retry an activation charge for a pending mandate.
     */
    public function triggerActivationCharge(
        Customer $customer,
        DirectDebitMandate $directDebitMandate,
    ): JsonResponse {
        try {
            $response = $this->directDebit->triggerActivationCharge($directDebitMandate);
        } catch (PaystackException $exception) {
            return response()->json(['message' => $exception->getMessage()], 422);
        }

        $message = (string) ($response['message'] ?? 'Mandate activation charge queued.');

        return response()->json(['message' => $message]);
    }

    /**
     * Charge an active Direct Debit mandate on demand.
     */
    public function charge(
        Request $request,
        Customer $customer,
        DirectDebitMandate $directDebitMandate,
    ): JsonResponse {
        $data = $request->validate([
            'amount' => ['nullable', 'numeric', 'min:0.01', 'max:99999999'],
            'queue' => ['sometimes', 'boolean'],
        ]);

        $amount = isset($data['amount'])
            ? (float) $data['amount']
            : ($customer->auto_pay_amount ? min((float) $customer->auto_pay_amount, $customer->balance()) : $customer->balance());

        try {
            $charge = $this->directDebit->chargeMandate(
                mandate: $directDebitMandate,
                amountMajor: $amount,
                queue: $request->boolean('queue'),
            );
        } catch (PaystackException $exception) {
            return response()->json(['message' => $exception->getMessage()], 422);
        }

        $message = match ($charge->status) {
            DebitChargeStatus::Success => 'Direct debit charge succeeded and was recorded on the ledger.',
            DebitChargeStatus::Pending => 'Direct debit charge submitted and awaiting Paystack confirmation.',
            default => 'Direct debit charge did not succeed: '.($charge->gateway_response ?? 'Unknown error'),
        };

        return response()->json([
            'message' => $message,
            'charge' => (new DirectDebitChargeResource($charge))->resolve($request),
        ]);
    }

    /**
     * Verify a pending Direct Debit charge server-side with Paystack.
     */
    public function verifyCharge(
        Request $request,
        Customer $customer,
        DirectDebitCharge $directDebitCharge,
    ): JsonResponse {
        try {
            $directDebitCharge = $this->directDebit->verifyCharge($directDebitCharge);
        } catch (PaystackException $exception) {
            return response()->json(['message' => $exception->getMessage()], 422);
        }

        return response()->json([
            'message' => "Charge status: {$directDebitCharge->status->value}.",
            'charge' => (new DirectDebitChargeResource($directDebitCharge))->resolve($request),
        ]);
    }

    /**
     * Revoke and deactivate a customer's Direct Debit mandate.
     */
    public function deactivate(
        Request $request,
        Customer $customer,
        DirectDebitMandate $directDebitMandate,
    ): JsonResponse {
        try {
            $directDebitMandate = $this->directDebit->deactivateMandate($directDebitMandate);
        } catch (PaystackException $exception) {
            return response()->json(['message' => $exception->getMessage()], 422);
        }

        return response()->json([
            'message' => 'Direct debit mandate deactivated.',
            'mandate' => (new DirectDebitMandateResource($directDebitMandate))->resolve($request),
        ]);
    }
}
