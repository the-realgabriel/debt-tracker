<?php

namespace App\Http\Controllers;

use App\Http\Resources\CustomerResource;
use App\Http\Resources\TransactionResource;
use App\MandateStatus;
use App\Models\Customer;
use App\Models\Transaction;
use App\Services\PortfolioContextService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function __construct(private readonly PortfolioContextService $portfolioContext) {}

    /**
     * Portfolio overview metrics, repayment trajectory, due auto-debit queue, and recent ledger entries.
     */
    public function index(Request $request): JsonResponse
    {
        $customers = Customer::query()
            ->withBalances()
            ->withCount('financialRecords')
            ->with(['activeDirectDebitMandate', 'latestDirectDebitMandate'])
            ->orderBy('name')
            ->get();

        $totalOwed = round((float) $customers->sum(fn (Customer $customer): float => $customer->balance()), 2);
        $totalCredit = round((float) Transaction::query()->where('type', 'debt')->sum('amount'), 2);
        $totalCollected = round((float) Transaction::query()->where('type', 'payment')->sum('amount'), 2);
        $totalLimit = round((float) $customers->sum(fn (Customer $customer): float => (float) ($customer->credit_limit ?? 0)), 2);

        $orgCount = $customers->count();
        $activeBorrowers = $customers->filter(fn (Customer $customer): bool => $customer->balance() > 0)->count();

        $dueCustomers = $customers->filter(fn (Customer $customer): bool => $customer->auto_pay_enabled
            && $customer->auto_pay_day !== null
            && $customer->auto_pay_day <= today()->day
            && $customer->balance() > 0)->values();

        $activeMandates = $customers->filter(fn (Customer $customer): bool => $customer->activeDirectDebitMandate !== null)->count();
        $pendingMandates = $customers->filter(function (Customer $customer): bool {
            $mandate = $customer->latestDirectDebitMandate;

            return $customer->activeDirectDebitMandate === null
                && $mandate !== null
                && in_array($mandate->status, [MandateStatus::Pending, MandateStatus::Created], true);
        })->count();
        $unlinkedMandates = max(0, $orgCount - $activeMandates - $pendingMandates);

        $orgsWithFinancials = $customers->filter(fn (Customer $customer): bool => (int) $customer->financial_records_count > 0)->count();
        $orgsWithoutFinancials = max(0, $orgCount - $orgsWithFinancials);

        $recoveryRate = $totalCredit > 0 ? (int) min(100, round(($totalCollected / $totalCredit) * 100)) : 0;
        $directDebitCoverage = $orgCount > 0 ? (int) round(($activeMandates / $orgCount) * 100) : 0;
        $financialsCoverage = $orgCount > 0 ? (int) round(($orgsWithFinancials / $orgCount) * 100) : 0;
        $utilizationRate = $totalLimit > 0 ? (int) min(100, round(($totalOwed / $totalLimit) * 100)) : 0;

        $healthScore = $orgCount === 0
            ? 0
            : (int) min(100, max(12, round(
                ($recoveryRate * 0.45)
                + ($directDebitCoverage * 0.35)
                + ($financialsCoverage * 0.20)
            )));

        $recentTransactions = Transaction::query()
            ->with('customer:id,name,industry')
            ->latest('transaction_date')
            ->latest('id')
            ->take(8)
            ->get();

        $repaymentTrend = collect(range(5, 0))->map(function (int $weeksAgo): array {
            $end = today()->subDays($weeksAgo * 5);
            $start = $end->copy()->subDays(4);

            $disbursed = (float) Transaction::query()
                ->where('type', 'debt')
                ->whereBetween('transaction_date', [$start->toDateString(), $end->toDateString()])
                ->sum('amount');

            $repaid = (float) Transaction::query()
                ->where('type', 'payment')
                ->whereBetween('transaction_date', [$start->toDateString(), $end->toDateString()])
                ->sum('amount');

            return [
                'label' => $end->format('M j'),
                'disbursed' => round($disbursed, 2),
                'repaid' => round($repaid, 2),
            ];
        })->all();

        return response()->json([
            'totals' => [
                'owed' => $totalOwed,
                'credit' => $totalCredit,
                'collected' => $totalCollected,
                'credit_limit' => $totalLimit,
            ],
            'portfolio' => [
                'organization_count' => $orgCount,
                'active_borrowers' => $activeBorrowers,
                'recovery_rate' => $recoveryRate,
                'utilization_rate' => $utilizationRate,
                'direct_debit_active' => $activeMandates,
                'direct_debit_pending' => $pendingMandates,
                'direct_debit_unlinked' => $unlinkedMandates,
                'direct_debit_coverage' => $directDebitCoverage,
                'financials_uploaded_orgs' => $orgsWithFinancials,
                'financials_missing_orgs' => $orgsWithoutFinancials,
                'financials_coverage' => $financialsCoverage,
                'health_score' => $healthScore,
                'repayment_trend' => $repaymentTrend,
            ],
            'due_customers' => CustomerResource::collection($dueCustomers)->resolve($request),
            'recent_transactions' => TransactionResource::collection($recentTransactions)->resolve($request),
            'nav_context' => $this->portfolioContext->build(),
        ]);
    }
}
