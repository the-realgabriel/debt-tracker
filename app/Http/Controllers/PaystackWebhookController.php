<?php

namespace App\Http\Controllers;

use App\Services\Paystack\DirectDebitService;
use App\Services\Paystack\PaystackClient;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PaystackWebhookController extends Controller
{
    public function __construct(
        private readonly PaystackClient $paystack,
        private readonly DirectDebitService $directDebit,
    ) {}

    /**
     * Handle incoming Paystack webhook notifications after verifying HMAC-SHA512 signature.
     */
    public function __invoke(Request $request): JsonResponse
    {
        $rawBody = $request->getContent();
        $signature = $request->header('x-paystack-signature');

        if (! $this->paystack->verifyWebhookSignature($rawBody, is_string($signature) ? $signature : null)) {
            return response()->json(['message' => 'Invalid Paystack signature.'], 401);
        }

        $payload = json_decode($rawBody, true);

        if (! is_array($payload)) {
            return response()->json(['message' => 'Invalid webhook payload.'], 400);
        }

        $this->directDebit->handleWebhook($payload);

        return response()->json(['received' => true]);
    }
}
