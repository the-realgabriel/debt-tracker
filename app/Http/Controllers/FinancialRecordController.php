<?php

namespace App\Http\Controllers;

use App\Http\Resources\FinancialRecordResource;
use App\Models\Customer;
use App\Models\FinancialRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class FinancialRecordController extends Controller
{
    /**
     * Store a financial record (bank statement, audited financials, etc.) for ML credit risk assessment.
     */
    public function store(Request $request, Customer $customer): JsonResponse
    {
        $data = $request->validate([
            'file' => ['required', 'file', 'mimes:pdf,csv,txt,xls,xlsx', 'max:15360'],
            'document_type' => ['required', 'in:bank_statement,audited_financials,cashflow_statement,tax_clearance,other'],
            'period_label' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $uploadedFile = $request->file('file');
        $storagePath = $uploadedFile->store("financial-records/{$customer->id}", 'local');

        $record = $customer->financialRecords()->create([
            'document_type' => $data['document_type'],
            'original_name' => $uploadedFile->getClientOriginalName(),
            'storage_path' => $storagePath,
            'mime_type' => $uploadedFile->getClientMimeType(),
            'size_bytes' => $uploadedFile->getSize() ?: 0,
            'period_label' => $data['period_label'] ?? null,
            'status' => 'pending_assessment',
            'notes' => $data['notes'] ?? null,
        ]);

        $record->setRelation('customer', $customer);

        return response()->json([
            'message' => 'Financial record uploaded and queued for ML risk assessment.',
            'data' => (new FinancialRecordResource($record))->resolve($request),
        ], 201);
    }

    /**
     * Remove an uploaded financial record and its underlying private file.
     */
    public function destroy(Customer $customer, FinancialRecord $financialRecord): JsonResponse
    {
        if (filled($financialRecord->storage_path) && Storage::disk('local')->exists($financialRecord->storage_path)) {
            Storage::disk('local')->delete($financialRecord->storage_path);
        }

        $financialRecord->delete();

        return response()->json([
            'message' => 'Financial record removed.',
        ]);
    }
}
