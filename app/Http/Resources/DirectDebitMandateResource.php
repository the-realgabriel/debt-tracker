<?php

namespace App\Http\Resources;

use App\Models\DirectDebitMandate;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin DirectDebitMandate
 */
class DirectDebitMandateResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return $this->resource->toSummaryArray();
    }
}
