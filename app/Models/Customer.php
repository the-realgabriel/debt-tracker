<?php

namespace App\Models;

use App\MandateStatus;
use Database\Factories\CustomerFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Customer extends Model
{
    /** @use HasFactory<CustomerFactory> */
    use HasFactory;

    /** @var array<int, string> */
    protected $fillable = [
        'name',
        'registration_number',
        'industry',
        'contact_person',
        'email',
        'phone',
        'paystack_customer_id',
        'paystack_customer_code',
        'address_street',
        'address_city',
        'address_state',
        'auto_pay_enabled',
        'auto_pay_day',
        'auto_pay_amount',
        'credit_limit',
        'risk_score',
        'risk_tier',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'paystack_customer_id' => 'integer',
            'auto_pay_enabled' => 'boolean',
            'auto_pay_day' => 'integer',
            'auto_pay_amount' => 'decimal:2',
            'credit_limit' => 'decimal:2',
            'risk_score' => 'integer',
        ];
    }

    /**
     * All loan ledger entries for this organization, newest first.
     */
    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class)->latest('transaction_date');
    }

    /**
     * All Paystack Direct Debit mandates associated with this organization.
     */
    public function directDebitMandates(): HasMany
    {
        return $this->hasMany(DirectDebitMandate::class)->latest('id');
    }

    /**
     * The organization's currently active Direct Debit mandate, if any.
     */
    public function activeDirectDebitMandate(): HasOne
    {
        return $this->hasOne(DirectDebitMandate::class)
            ->where('status', MandateStatus::Active->value)
            ->latestOfMany();
    }

    /**
     * The organization's latest non-revoked, non-failed Direct Debit mandate (active, created, or pending).
     */
    public function latestDirectDebitMandate(): HasOne
    {
        return $this->hasOne(DirectDebitMandate::class)
            ->whereNotIn('status', [MandateStatus::Revoked->value, MandateStatus::Failed->value])
            ->latestOfMany();
    }

    /**
     * All Direct Debit charge attempts made for this organization.
     */
    public function directDebitCharges(): HasMany
    {
        return $this->hasMany(DirectDebitCharge::class)->latest('id');
    }

    /**
     * Financial records uploaded for ML credit risk assessment.
     */
    public function financialRecords(): HasMany
    {
        return $this->hasMany(FinancialRecord::class)->latest('id');
    }

    /**
     * Outstanding loan principal: total disbursed minus total repaid.
     *
     * When the list was loaded with scopeWithBalances(), the pre-computed sums
     * are used; otherwise two small aggregate queries are run on demand.
     */
    public function balance(): float
    {
        $debts = $this->total_debts;
        $payments = $this->total_payments;

        if ($debts === null || $payments === null) {
            $debts = $this->transactions()->where('type', 'debt')->sum('amount');
            $payments = $this->transactions()->where('type', 'payment')->sum('amount');
        }

        return round((float) $debts - (float) $payments, 2);
    }

    /**
     * Add the two balance columns to a query so a whole table can be shown
     * without running extra queries for every row.
     */
    public function scopeWithBalances(Builder $query): void
    {
        $query
            ->withSum(['transactions as total_debts' => fn (Builder $query) => $query->where('type', 'debt')], 'amount')
            ->withSum(['transactions as total_payments' => fn (Builder $query) => $query->where('type', 'payment')], 'amount');
    }

    /**
     * The shape sent to the React pages.
     *
     * @return array<string, mixed>
     */
    public function toLedgerArray(): array
    {
        $mandate = match (true) {
            $this->relationLoaded('activeDirectDebitMandate') && $this->activeDirectDebitMandate !== null => $this->activeDirectDebitMandate->toSummaryArray(),
            $this->relationLoaded('latestDirectDebitMandate') => $this->latestDirectDebitMandate?->toSummaryArray(),
            default => null,
        };

        $financialRecordsCount = isset($this->financial_records_count)
            ? (int) $this->financial_records_count
            : ($this->relationLoaded('financialRecords') ? $this->financialRecords->count() : 0);

        $balance = $this->balance();
        $creditLimit = $this->credit_limit === null ? null : (float) $this->credit_limit;

        return [
            'id' => $this->id,
            'name' => $this->name,
            'registration_number' => $this->registration_number,
            'industry' => $this->industry,
            'contact_person' => $this->contact_person,
            'email' => $this->email,
            'phone' => $this->phone,
            'address_street' => $this->address_street,
            'address_city' => $this->address_city,
            'address_state' => $this->address_state,
            'balance' => $balance,
            'total_disbursed' => $this->total_debts === null ? null : round((float) $this->total_debts, 2),
            'total_repaid' => $this->total_payments === null ? null : round((float) $this->total_payments, 2),
            'credit_limit' => $creditLimit,
            'utilization_pct' => $creditLimit && $creditLimit > 0
                ? (int) min(100, round(($balance / $creditLimit) * 100))
                : null,
            'risk_score' => $this->risk_score,
            'risk_tier' => $this->risk_tier,
            'auto_pay_enabled' => $this->auto_pay_enabled,
            'auto_pay_day' => $this->auto_pay_day,
            'auto_pay_amount' => $this->auto_pay_amount === null ? null : (float) $this->auto_pay_amount,
            'direct_debit_mandate' => $mandate,
            'financial_records_count' => $financialRecordsCount,
            'onboarding' => [
                'profile_complete' => filled($this->name) && filled($this->email),
                'bank_linked' => $mandate !== null && $mandate['status'] === MandateStatus::Active->value,
                'bank_pending' => $mandate !== null && in_array($mandate['status'], [MandateStatus::Pending->value, MandateStatus::Created->value], true),
                'financials_uploaded' => $financialRecordsCount > 0,
            ],
        ];
    }
}
