<?php

namespace App\Http\Controllers;

use App\Http\Resources\CustomerResource;
use App\Http\Resources\FinancialRecordResource;
use App\Models\Customer;
use App\Models\FinancialRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RiskAssessmentController extends Controller
{
    /**
     * ML Credit Risk Assessment hub across all onboarded organizations.
     */
    public function index(Request $request): JsonResponse
    {
        $organizations = Customer::query()
            ->withBalances()
            ->withCount('financialRecords')
            ->with(['activeDirectDebitMandate', 'latestDirectDebitMandate'])
            ->orderBy('name')
            ->get();

        $recentRecords = FinancialRecord::query()
            ->with('customer:id,name')
            ->latest('id')
            ->take(25)
            ->get();

        $totalOrganizations = $organizations->count();
        $withFinancials = $organizations->filter(fn (Customer $org): bool => (int) $org->financial_records_count > 0)->count();
        $withActiveMandate = $organizations->filter(fn (Customer $org): bool => $org->activeDirectDebitMandate !== null)->count();
        $scoredOrganizations = $organizations->filter(fn (Customer $org): bool => $org->risk_score !== null)->count();

        return response()->json([
            'organizations' => CustomerResource::collection($organizations)->resolve($request),
            'recent_records' => FinancialRecordResource::collection($recentRecords)->resolve($request),
            'summary' => [
                'total_organizations' => $totalOrganizations,
                'with_financials' => $withFinancials,
                'with_active_mandate' => $withActiveMandate,
                'scored_organizations' => $scoredOrganizations,
                'total_records' => FinancialRecord::query()->count(),
                'coverage_pct' => $totalOrganizations > 0 ? (int) round(($withFinancials / $totalOrganizations) * 100) : 0,
            ],
        ]);
    }
}
