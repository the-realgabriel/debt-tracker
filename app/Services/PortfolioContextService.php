<?php

namespace App\Services;

use App\MandateStatus;
use App\Models\Customer;
use App\Models\DirectDebitMandate;
use App\Services\Paystack\PaystackClient;

class PortfolioContextService
{
    public function __construct(private readonly PaystackClient $paystack) {}

    /**
     * Build lightweight top-bar organization avatars and actionable portfolio alerts.
     *
     * @return array<string, mixed>
     */
    public function build(): array
    {
        $organizations = Customer::query()
            ->withBalances()
            ->withCount('financialRecords')
            ->with(['activeDirectDebitMandate', 'latestDirectDebitMandate'])
            ->orderBy('name')
            ->get();

        $dueOrgs = $organizations->filter(fn (Customer $org): bool => $org->auto_pay_enabled
            && $org->auto_pay_day !== null
            && $org->auto_pay_day <= today()->day
            && $org->balance() > 0);

        $pendingMandates = $organizations->filter(function (Customer $org): bool {
            $mandate = $org->latestDirectDebitMandate;

            return $org->activeDirectDebitMandate === null
                && $mandate instanceof DirectDebitMandate
                && in_array($mandate->status, [MandateStatus::Pending, MandateStatus::Created], true);
        });

        $unlinkedMandates = $organizations->filter(fn (Customer $org): bool => $org->activeDirectDebitMandate === null
            && $org->latestDirectDebitMandate === null);

        $missingFinancials = $organizations->filter(fn (Customer $org): bool => (int) $org->financial_records_count === 0);

        $alerts = [];

        if ($unlinkedMandates->isNotEmpty()) {
            $firstUnlinked = $unlinkedMandates->first();
            $alerts[] = [
                'id' => 'unlinked-mandates',
                'type' => 'warning',
                'actionable' => false,
                'unread' => true,
                'title' => $unlinkedMandates->count() === 1
                    ? 'Direct debit not linked'
                    : $unlinkedMandates->count().' orgs missing Direct Debit',
                'subtitle' => $unlinkedMandates->count() === 1 && $firstUnlinked
                    ? $firstUnlinked->name.' · Link bank account'
                    : 'Link Paystack mandates for auto-collection',
                'time' => 'Now',
                'href' => $firstUnlinked ? "/customers/{$firstUnlinked->id}" : '/customers',
            ];
        }

        if ($dueOrgs->isNotEmpty()) {
            $dueSum = (float) $dueOrgs->sum(fn (Customer $org): float => $org->auto_pay_amount
                ? min((float) $org->auto_pay_amount, $org->balance())
                : $org->balance());

            $alerts[] = [
                'id' => 'collect-due-repayments',
                'type' => 'decision',
                'actionable' => true,
                'unread' => true,
                'title' => 'Collection approval needed',
                'subtitle' => $dueOrgs->count().' organization repayment(s) due · ₦'.number_format($dueSum, 2),
                'time' => 'Today',
                'action_endpoint' => '/api/v1/auto-pay/run',
                'accept_label' => 'Collect now',
                'decline_label' => 'Later',
            ];
        }

        if ($pendingMandates->isNotEmpty()) {
            $firstPending = $pendingMandates->first();
            $alerts[] = [
                'id' => 'pending-mandates',
                'type' => 'clock',
                'actionable' => false,
                'unread' => true,
                'title' => $pendingMandates->count().' mandate(s) awaiting activation',
                'subtitle' => $firstPending ? $firstPending->name.' · Verify with Paystack' : 'Pending bank verification',
                'time' => 'Pending',
                'href' => $firstPending ? "/customers/{$firstPending->id}" : '/customers',
            ];
        }

        if ($missingFinancials->isNotEmpty()) {
            $alerts[] = [
                'id' => 'missing-financials',
                'type' => 'document',
                'actionable' => false,
                'unread' => false,
                'title' => $missingFinancials->count().' org(s) awaiting bank statements',
                'subtitle' => 'Upload financial records for ML risk scoring',
                'time' => 'Risk',
                'href' => '/risk',
            ];
        }

        $alerts[] = [
            'id' => 'paystack-feed',
            'type' => 'link',
            'actionable' => false,
            'unread' => false,
            'title' => $this->paystack->isConfigured() ? 'Paystack Direct Debit active' : 'Paystack in demo mode',
            'subtitle' => $this->paystack->isConfigured() ? 'Mandate webhooks & NGN debits ready' : 'Configure PAYSTACK_SECRET_KEY to debit',
            'time' => 'System',
            'href' => '/customers',
        ];

        return [
            'organizations_count' => $organizations->count(),
            'organization_avatars' => $organizations->take(4)->map(fn (Customer $org): array => [
                'id' => $org->id,
                'name' => $org->name,
            ])->values()->all(),
            'alerts' => array_slice($alerts, 0, 5),
            'unread_alerts_count' => collect($alerts)->where('unread', true)->count(),
        ];
    }
}
