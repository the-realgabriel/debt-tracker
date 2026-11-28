<?php

namespace App\Models;

use App\DebitChargeStatus;
use Database\Factories\DirectDebitChargeFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DirectDebitCharge extends Model
{
    /** @use HasFactory<DirectDebitChargeFactory> */
    use HasFactory;

    /** @var array<int, string> */
    protected $fillable = [
        'customer_id',
        'direct_debit_mandate_id',
        'transaction_id',
        'reference',
        'amount_kobo',
        'currency',
        'status',
        'gateway_response',
        'paid_at',
        'billing_period',
        'meta',
    ];

    /** @var array<string, mixed> */
    protected $attributes = [
        'currency' => 'NGN',
        'status' => 'pending',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'amount_kobo' => 'integer',
            'status' => DebitChargeStatus::class,
            'paid_at' => 'datetime',
            'meta' => 'array',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function mandate(): BelongsTo
    {
        return $this->belongsTo(DirectDebitMandate::class, 'direct_debit_mandate_id');
    }

    public function transaction(): BelongsTo
    {
        return $this->belongsTo(Transaction::class);
    }

    /**
     * Amount expressed in major currency units (e.g. NGN).
     */
    public function amountMajor(): float
    {
        return round($this->amount_kobo / 100, 2);
    }

    /**
     * @return array<string, mixed>
     */
    public function toSummaryArray(): array
    {
        return [
            'id' => $this->id,
            'reference' => $this->reference,
            'status' => $this->status->value,
            'amount' => $this->amountMajor(),
            'amount_kobo' => $this->amount_kobo,
            'currency' => $this->currency,
            'gateway_response' => $this->gateway_response,
            'paid_at' => $this->paid_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'transaction_id' => $this->transaction_id,
        ];
    }
}
