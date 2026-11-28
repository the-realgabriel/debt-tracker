<?php

namespace App\Models;

use Database\Factories\FinancialRecordFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FinancialRecord extends Model
{
    /** @use HasFactory<FinancialRecordFactory> */
    use HasFactory;

    /** @var array<int, string> */
    protected $fillable = [
        'customer_id',
        'document_type',
        'original_name',
        'storage_path',
        'mime_type',
        'size_bytes',
        'period_label',
        'status',
        'notes',
        'assessed_at',
    ];

    /** @var array<string, mixed> */
    protected $attributes = [
        'document_type' => 'bank_statement',
        'status' => 'pending_assessment',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'size_bytes' => 'integer',
            'assessed_at' => 'datetime',
        ];
    }

    /**
     * The organization that owns this financial record.
     */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    /**
     * Human-readable label for the uploaded document type.
     */
    public function documentTypeLabel(): string
    {
        return match ($this->document_type) {
            'bank_statement' => 'Bank statement',
            'audited_financials' => 'Audited financials',
            'cashflow_statement' => 'Cashflow statement',
            'tax_clearance' => 'Tax & filing record',
            default => 'Financial record',
        };
    }

    /**
     * @return array<string, mixed>
     */
    public function toSummaryArray(): array
    {
        return [
            'id' => $this->id,
            'customer_id' => $this->customer_id,
            'customer_name' => $this->relationLoaded('customer') ? $this->customer?->name : null,
            'document_type' => $this->document_type,
            'document_type_label' => $this->documentTypeLabel(),
            'original_name' => $this->original_name,
            'mime_type' => $this->mime_type,
            'size_bytes' => $this->size_bytes,
            'period_label' => $this->period_label,
            'status' => $this->status,
            'notes' => $this->notes,
            'assessed_at' => $this->assessed_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
