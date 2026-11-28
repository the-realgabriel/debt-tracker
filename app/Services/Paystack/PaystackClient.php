<?php

namespace App\Services\Paystack;

use App\Exceptions\Paystack\PaystackException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Throwable;

class PaystackClient
{
    public function isConfigured(): bool
    {
        return filled($this->secretKey());
    }

    /**
     * List Nigerian banks that support Paystack Direct Debit.
     *
     * @return array<int, array<string, mixed>>
     */
    public function listDirectDebitBanks(string $country = 'nigeria'): array
    {
        $response = $this->send(fn (): Response => $this->request(retryable: true)->get('/bank', [
            'country' => $country,
            'currency' => config('services.paystack.currency', 'NGN'),
        ]));

        $data = $this->unwrap($response);

        if (! is_array($data)) {
            return [];
        }

        return array_values(array_filter(
            $data,
            static fn (mixed $bank): bool => is_array($bank)
                && (bool) ($bank['available_for_direct_debit'] ?? false) === true
                && (bool) ($bank['active'] ?? true) === true,
        ));
    }

    /**
     * Initialize a reusable Direct Debit authorization for a customer.
     *
     * @param  array{number: string, bank_code: string}|null  $account
     * @param  array{street: string, city: string, state: string}|null  $address
     * @return array<string, mixed>
     */
    public function initializeDirectDebitAuthorization(
        string $email,
        ?string $callbackUrl = null,
        ?array $account = null,
        ?array $address = null,
        bool $useHostedUrl = true,
    ): array {
        $payload = [
            'email' => $email,
            'channel' => 'direct_debit',
            'use_hosted_url' => $useHostedUrl,
        ];

        if (filled($callbackUrl)) {
            $payload['callback_url'] = $callbackUrl;
        }

        if ($account !== null) {
            $payload['account'] = $account;
        }

        if ($address !== null) {
            $payload['address'] = $address;
        }

        $response = $this->send(fn (): Response => $this->request()->post('/customer/authorization/initialize', $payload));

        return $this->unwrap($response);
    }

    /**
     * Check the status of an authorization initialization request.
     *
     * @return array<string, mixed>
     */
    public function verifyAuthorization(string $reference): array
    {
        $response = $this->send(fn (): Response => $this->request(retryable: true)
            ->get('/customer/authorization/verify/'.rawurlencode($reference)));

        return $this->unwrap($response);
    }

    /**
     * Deactivate an existing authorization code.
     *
     * @return array<string, mixed>
     */
    public function deactivateAuthorization(string $authorizationCode): array
    {
        $response = $this->send(fn (): Response => $this->request()->post('/customer/authorization/deactivate', [
            'authorization_code' => $authorizationCode,
        ]));

        return $this->unwrapRaw($response);
    }

    /**
     * Trigger activation charges on pending mandates for one or more Paystack customer IDs.
     *
     * @param  array<int, int>  $customerIds
     * @return array<string, mixed>
     */
    public function triggerActivationCharge(array $customerIds): array
    {
        $response = $this->send(fn (): Response => $this->request()->put('/directdebit/activation-charge', [
            'customer_ids' => array_values($customerIds),
        ]));

        return $this->unwrapRaw($response);
    }

    /**
     * Trigger an activation charge on a specific inactive mandate for a Paystack customer.
     *
     * @return array<string, mixed>
     */
    public function triggerCustomerActivationCharge(int $paystackCustomerId, int $authorizationId): array
    {
        $response = $this->send(fn (): Response => $this->request()->put("/customer/{$paystackCustomerId}/directdebit-activation-charge", [
            'authorization_id' => $authorizationId,
        ]));

        return $this->unwrapRaw($response);
    }

    /**
     * List Direct Debit mandate authorizations across the integration.
     *
     * @return array<string, mixed>
     */
    public function listMandateAuthorizations(?string $status = null, ?string $cursor = null, int $perPage = 50): array
    {
        $query = array_filter([
            'status' => $status,
            'cursor' => $cursor,
            'per_page' => $perPage,
        ], static fn (mixed $value): bool => $value !== null && $value !== '');

        $response = $this->send(fn (): Response => $this->request(retryable: true)->get('/directdebit/mandate-authorizations', $query));

        return $this->unwrapRaw($response);
    }

    /**
     * Fetch Direct Debit mandates belonging to a single Paystack customer.
     *
     * @return array<int, array<string, mixed>>
     */
    public function fetchCustomerMandateAuthorizations(int $paystackCustomerId): array
    {
        $response = $this->send(fn (): Response => $this->request(retryable: true)
            ->get("/customer/{$paystackCustomerId}/directdebit-mandate-authorizations"));

        return $this->unwrap($response);
    }

    /**
     * Charge a reusable Direct Debit authorization. Amount MUST be in smallest currency unit (kobo).
     *
     * @param  array<string, mixed>  $metadata
     * @return array<string, mixed>
     */
    public function chargeAuthorization(
        string $email,
        int $amountKobo,
        string $authorizationCode,
        string $reference,
        ?string $currency = null,
        array $metadata = [],
        bool $queue = false,
    ): array {
        $payload = [
            'email' => $email,
            'amount' => $amountKobo,
            'authorization_code' => $authorizationCode,
            'reference' => $reference,
            'currency' => $currency ?? (string) config('services.paystack.currency', 'NGN'),
        ];

        if ($metadata !== []) {
            $payload['metadata'] = json_encode($metadata, JSON_THROW_ON_ERROR);
        }

        if ($queue) {
            $payload['queue'] = true;
        }

        $response = $this->send(fn (): Response => $this->request()->post('/transaction/charge_authorization', $payload));

        return $this->unwrap($response);
    }

    /**
     * Verify a transaction server-side by reference before recording value.
     *
     * @return array<string, mixed>
     */
    public function verifyTransaction(string $reference): array
    {
        $response = $this->send(fn (): Response => $this->request(retryable: true)
            ->get('/transaction/verify/'.rawurlencode($reference)));

        return $this->unwrap($response);
    }

    /**
     * Verify Paystack's X-Paystack-Signature header (HMAC-SHA512 of raw body).
     */
    public function verifyWebhookSignature(string $rawPayload, ?string $signature): bool
    {
        $secret = $this->webhookSecret();

        if (! filled($secret) || ! filled($signature)) {
            return false;
        }

        $expected = hash_hmac('sha512', $rawPayload, $secret);

        return hash_equals($expected, $signature);
    }

    /**
     * Execute a Paystack HTTP call and convert transport failures into PaystackException.
     *
     * @param  callable(): Response  $callback
     */
    private function send(callable $callback): Response
    {
        try {
            return $callback();
        } catch (ConnectionException $exception) {
            throw new PaystackException(
                'Could not reach Paystack. Please check your connection and try again.',
                503,
                previous: $exception,
            );
        }
    }

    private function request(bool $retryable = false): PendingRequest
    {
        $secretKey = $this->secretKey();

        if (! filled($secretKey)) {
            throw new PaystackException('Paystack secret key is not configured.');
        }

        $client = Http::baseUrl(rtrim((string) config('services.paystack.base_url', 'https://api.paystack.co'), '/'))
            ->withToken($secretKey)
            ->acceptJson()
            ->asJson()
            ->connectTimeout(5)
            ->timeout(15);

        if ($retryable) {
            $client = $client->retry(
                [150, 500],
                0,
                static function (Throwable $exception): bool {
                    return $exception instanceof ConnectionException
                        || ($exception instanceof RequestException
                            && ($exception->response->serverError() || $exception->response->status() === 429));
                },
                throw: false,
            );
        }

        return $client;
    }

    /**
     * @return array<string, mixed>
     */
    private function unwrap(Response $response): array
    {
        $body = $this->unwrapRaw($response);
        $data = $body['data'] ?? [];

        return is_array($data) ? $data : [];
    }

    /**
     * @return array<string, mixed>
     */
    private function unwrapRaw(Response $response): array
    {
        $body = $response->json();

        if (! is_array($body)) {
            $body = [];
        }

        if (! $response->successful() || ($body['status'] ?? false) !== true) {
            $message = is_string($body['message'] ?? null)
                ? $body['message']
                : "Paystack API request failed with HTTP {$response->status()}.";

            throw new PaystackException($message, $response->status(), $body);
        }

        return $body;
    }

    private function secretKey(): ?string
    {
        $key = config('services.paystack.secret_key');

        return is_string($key) && $key !== '' ? $key : null;
    }

    private function webhookSecret(): ?string
    {
        $webhookSecret = config('services.paystack.webhook_secret');

        if (is_string($webhookSecret) && $webhookSecret !== '') {
            return $webhookSecret;
        }

        return $this->secretKey();
    }
}
