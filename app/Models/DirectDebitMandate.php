<?php

namespace App\Models;

use App\MandateStatus;
use Database\Factories\DirectDebitMandateFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

class DirectDebitMandate extends Model
{
    /** @use HasFactory<DirectDebitMandateFactory> */
    use HasFactory;

    /**
     * Paystack enforces a 6-hour cooldown after mandate approval before the first debit.
     */
    public const int FIRST_CHARGE_COOLDOWN_HOURS = 6;

    /** @var array<int, string> */
    protected $fillable = [
        'customer_id',
        'reference',
        'access_code',
        'redirect_url',
        'status',
        'authorization_code',
        'paystack_authorization_id',
        'paystack_mandate_id',
        'bank_code',
        'bank_name',
        'account_number',
        'authorized_at',
        'revoked_at',
        'last_error',
        'meta',
    ];

    /** @var array<string, mixed> */
    protected $attributes = [
        'status' => 'pending',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'status' => MandateStatus::class,
            'paystack_authorization_id' => 'integer',
            'paystack_mandate_id' => 'integer',
            'authorized_at' => 'datetime',
            'revoked_at' => 'datetime',
            'meta' => 'array',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function charges(): HasMany
    {
        return $this->hasMany(DirectDebitCharge::class);
    }

    /**
     * Determine whether this mandate is active and has an authorization code.
     */
    public function isActive(): bool
    {
        return $this->status === MandateStatus::Active && filled($this->authorization_code);
    }

    /**
     * Determine whether Paystack's 6-hour post-authorization waiting period has passed.
     */
    public function isReadyToCharge(?Carbon $now = null): bool
    {
        if (! $this->isActive()) {
            return false;
        }

        if ($this->authorized_at === null) {
            return true;
        }

        $now ??= now();

        return $this->authorized_at->copy()->addHours(self::FIRST_CHARGE_COOLDOWN_HOURS)->lte($now);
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
            'authorization_code' => $this->authorization_code,
            'bank_code' => $this->bank_code,
            'bank_name' => $this->bank_name,
            'account_number' => $this->account_number,
            'redirect_url' => $this->redirect_url,
            'authorized_at' => $this->authorized_at?->toIso8601String(),
            'ready_to_charge' => $this->isReadyToCharge(),
            'revoked_at' => $this->revoked_at?->toIso8601String(),
        ];
    }
}
