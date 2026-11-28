<?php

namespace App\Models;

use Database\Factories\TransactionFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Transaction extends Model
{
    /** @use HasFactory<TransactionFactory> */
    use HasFactory;

    /** @var array<int, string> */
    protected $fillable = [
        'customer_id',
        'type',
        'amount',
        'description',
        'reference',
        'transaction_date',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'transaction_date' => 'date',
        ];
    }

    /**
     * The customer this entry belongs to.
     */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    /**
     * Human-friendly label used in the tables.
     */
    public function label(): string
    {
        return $this->type === 'debt' ? 'Loan disbursed' : 'Repayment received';
    }

    /**
     * The shape sent to the React tables.
     *
     * @return array<string, mixed>
     */
    public function toLedgerArray(): array
    {
        return [
            'id' => $this->id,
            'customer_id' => $this->customer_id,
            'customer_name' => $this->customer?->name,
            'type' => $this->type,
            'label' => $this->label(),
            'amount' => (float) $this->amount,
            'description' => $this->description,
            'transaction_date' => $this->transaction_date?->toDateString(),
        ];
    }
}
