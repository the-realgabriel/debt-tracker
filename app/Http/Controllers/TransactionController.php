<?php

namespace App\Http\Controllers;

use App\Http\Resources\TransactionResource;
use App\Models\Customer;
use App\Models\Transaction;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class TransactionController extends Controller
{
    /**
     * Full loan disbursements and repayments ledger across all organizations.
     */
    public function index(Request $request): JsonResponse
    {
        $type = $request->string('type')->toString();
        $search = $request->string('search')->trim()->toString();
        $customerId = $request->integer('customer_id');

        $transactions = Transaction::query()
            ->with('customer:id,name,industry,registration_number')
            ->when(in_array($type, ['debt', 'payment'], true), fn (Builder $query) => $query->where('type', $type))
            ->when($customerId > 0, fn (Builder $query) => $query->where('customer_id', $customerId))
            ->when($search !== '', function (Builder $query) use ($search): void {
                $like = '%'.$search.'%';
                $query->where(function (Builder $sub) use ($like): void {
                    $sub->where('description', 'like', $like)
                        ->orWhere('reference', 'like', $like)
                        ->orWhereHas('customer', fn (Builder $customerQuery) => $customerQuery->where('name', 'like', $like));
                });
            })
            ->latest('transaction_date')
            ->latest('id')
            ->paginate(20);

        $totalDisbursed = (float) Transaction::query()->where('type', 'debt')->sum('amount');
        $totalRepaid = (float) Transaction::query()->where('type', 'payment')->sum('amount');

        return response()->json([
            'data' => TransactionResource::collection($transactions->getCollection())->resolve($request),
            'meta' => [
                'current_page' => $transactions->currentPage(),
                'last_page' => $transactions->lastPage(),
                'per_page' => $transactions->perPage(),
                'total' => $transactions->total(),
            ],
            'totals' => [
                'disbursed' => round($totalDisbursed, 2),
                'repaid' => round($totalRepaid, 2),
                'outstanding' => round(max(0, $totalDisbursed - $totalRepaid), 2),
                'count' => Transaction::query()->count(),
            ],
        ]);
    }

    /**
     * Add one entry to an organization's loan ledger.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'customer_id' => ['required', 'exists:customers,id'],
            'type' => ['required', 'in:debt,payment'],
            'amount' => ['required', 'numeric', 'min:0.01', 'max:999999999'],
            'description' => ['nullable', 'string', 'max:255'],
            'transaction_date' => ['required', 'date'],
        ]);

        $customer = Customer::query()->findOrFail($data['customer_id']);

        if ($data['type'] === 'payment' && (float) $data['amount'] > $customer->balance()) {
            throw ValidationException::withMessages([
                'amount' => ['This payment is larger than the outstanding balance.'],
            ]);
        }

        $transaction = Transaction::query()->create($data);
        $transaction->load('customer:id,name,industry');

        return response()->json([
            'message' => 'Entry recorded.',
            'data' => (new TransactionResource($transaction))->resolve($request),
        ], 201);
    }

    /**
     * Delete an entry, for example after a typing mistake.
     */
    public function destroy(Transaction $transaction): JsonResponse
    {
        $customerId = $transaction->customer_id;
        $transaction->delete();

        return response()->json([
            'message' => 'Entry removed.',
            'customer_id' => $customerId,
        ]);
    }
}
