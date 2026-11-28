import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Loader2, Plus, Zap } from 'lucide-react'
import AppLayout from '@/layouts/AppLayout'
import CustomerAvatar from '@/components/CustomerAvatar'
import EmptyState from '@/components/EmptyState'
import LoadingState from '@/components/LoadingState'
import StatCard from '@/components/StatCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { api } from '@/lib/api'
import { compactMoney, money, shortDate } from '@/lib/format'

export default function Dashboard() {
    const { paystackConfigured, setNavContext } = useAuth()
    const toast = useToast()

    const [state, setState] = useState(null)
    const [loading, setLoading] = useState(true)
    const [runningQueue, setRunningQueue] = useState(false)

    const loadDashboard = useCallback(async () => {
        try {
            const data = await api.get('/api/v1/dashboard')
            setState(data)
            if (data.nav_context) {
                setNavContext(data.nav_context)
            }
        } catch (err) {
            toast.error(err.message || 'Failed to load dashboard.')
        } finally {
            setLoading(false)
        }
    }, [setNavContext, toast])

    useEffect(() => {
        loadDashboard()
    }, [loadDashboard])

    useEffect(() => {
        const onMutated = () => loadDashboard()
        window.addEventListener('portfolio:mutated', onMutated)
        return () => window.removeEventListener('portfolio:mutated', onMutated)
    }, [loadDashboard])

    const runAutoPay = async () => {
        if (runningQueue) {
            return
        }

        setRunningQueue(true)
        try {
            const res = await api.post('/api/v1/auto-pay/run', {})
            toast.success(res.message, 'Auto-Debit Collection')
            await loadDashboard()
        } catch (err) {
            toast.error(err.message || 'Could not run automatic repayments.')
        } finally {
            setRunningQueue(false)
        }
    }

    const totals = state?.totals ?? { owed: 0, credit: 0, collected: 0, credit_limit: 0 }
    const portfolio = state?.portfolio ?? {}
    const dueCustomers = state?.due_customers ?? []
    const recentTransactions = state?.recent_transactions ?? []
    const trend = portfolio.repayment_trend ?? []
    const maxTrendValue = Math.max(
        1,
        ...trend.flatMap((point) => [Number(point.disbursed || 0), Number(point.repaid || 0)]),
    )

    return (
        <AppLayout
            title="Portfolio Overview"
            description="Corporate loan exposure, Paystack Direct Debit readiness, and repayment velocity."
            onPortfolioMutated={loadDashboard}
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    <Button asChild variant="outline" size="sm">
                        <Link to="/customers/create">
                            <Plus className="size-4" />
                            Onboard organization
                        </Link>
                    </Button>
                    <Button asChild size="sm">
                        <Link to="/transactions/create?type=debt">
                            <Plus className="size-4" />
                            Disburse loan
                        </Link>
                    </Button>
                </div>
            }
        >
            {loading ? (
                <LoadingState label="Loading portfolio metrics..." />
            ) : (
                <>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                        <StatCard
                            label="Outstanding Principal"
                            value={money(totals.owed)}
                            progress={portfolio.utilization_rate ?? 0}
                            hint={`${portfolio.active_borrowers ?? 0} active borrower(s) · ${portfolio.utilization_rate ?? 0}% of limit`}
                        />
                        <StatCard
                            label="Total Disbursed"
                            value={money(totals.credit)}
                            hint={`Facility pool: ${compactMoney(totals.credit_limit)}`}
                        />
                        <StatCard
                            label="Total Repaid"
                            value={money(totals.collected)}
                            progress={portfolio.recovery_rate ?? 0}
                            hint={`${portfolio.recovery_rate ?? 0}% principal recovery rate`}
                        />
                        <StatCard
                            label="Direct Debit Coverage"
                            value={`${portfolio.direct_debit_coverage ?? 0}%`}
                            progress={portfolio.direct_debit_coverage ?? 0}
                            hint={`${portfolio.direct_debit_active ?? 0} of ${portfolio.organization_count ?? 0} orgs linked`}
                        />
                    </div>

                    {/* Portfolio Health + 6-Period Trajectory */}
                    <div className="grid gap-4 lg:grid-cols-7">
                        <Card className="lg:col-span-3">
                            <CardHeader>
                                <div className="flex items-center justify-between">
                                    <CardTitle>Portfolio Readiness</CardTitle>
                                    <Badge variant="secondary">{portfolio.health_score ?? 0} / 100</Badge>
                                </div>
                                <CardDescription>
                                    Composite index across principal recovery, mandate linkage, and ML statement coverage.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-3 text-xs">
                                <div className="space-y-1">
                                    <div className="flex justify-between">
                                        <span className="text-muted-foreground">Repayment recovery</span>
                                        <span className="font-medium tabular-nums">{portfolio.recovery_rate ?? 0}%</span>
                                    </div>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                        <div
                                            className="h-full rounded-full bg-emerald-500"
                                            style={{ width: `${portfolio.recovery_rate ?? 0}%` }}
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <div className="flex justify-between">
                                        <span className="text-muted-foreground">Paystack Direct Debit active</span>
                                        <span className="font-medium tabular-nums">{portfolio.direct_debit_coverage ?? 0}%</span>
                                    </div>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                        <div
                                            className="h-full rounded-full bg-primary"
                                            style={{ width: `${portfolio.direct_debit_coverage ?? 0}%` }}
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <div className="flex justify-between">
                                        <span className="text-muted-foreground">Financial statements uploaded</span>
                                        <span className="font-medium tabular-nums">{portfolio.financials_coverage ?? 0}%</span>
                                    </div>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                        <div
                                            className="h-full rounded-full bg-sky-500"
                                            style={{ width: `${portfolio.financials_coverage ?? 0}%` }}
                                        />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="lg:col-span-4">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0">
                                <div>
                                    <CardTitle>30-Day Cashflow Trajectory</CardTitle>
                                    <CardDescription>5-day rolling disbursements vs. repayments.</CardDescription>
                                </div>
                                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                                    <span className="flex items-center gap-1.5">
                                        <span className="size-2 rounded-full bg-zinc-400 dark:bg-zinc-600" />
                                        Disbursed
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                        <span className="size-2 rounded-full bg-emerald-500" />
                                        Repaid
                                    </span>
                                </div>
                            </CardHeader>
                            <CardContent>
                                <div className="grid h-36 grid-cols-6 items-end gap-3 pt-4">
                                    {trend.map((point) => {
                                        const disbursedPct = Math.round(((point.disbursed || 0) / maxTrendValue) * 100)
                                        const repaidPct = Math.round(((point.repaid || 0) / maxTrendValue) * 100)

                                        return (
                                            <div key={point.label} className="flex h-full flex-col items-center justify-end gap-2">
                                                <div className="flex h-24 w-full items-end justify-center gap-1">
                                                    <div
                                                        title={`Disbursed: ${money(point.disbursed)}`}
                                                        className="w-3 rounded-t bg-zinc-300 transition-all dark:bg-zinc-700"
                                                        style={{ height: `${Math.max(disbursedPct, point.disbursed > 0 ? 8 : 2)}%` }}
                                                    />
                                                    <div
                                                        title={`Repaid: ${money(point.repaid)}`}
                                                        className="w-3 rounded-t bg-emerald-500 transition-all"
                                                        style={{ height: `${Math.max(repaidPct, point.repaid > 0 ? 8 : 2)}%` }}
                                                    />
                                                </div>
                                                <span className="text-[11px] text-muted-foreground">{point.label}</span>
                                            </div>
                                        )
                                    })}
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Recent Ledger + Auto-Debit Queue */}
                    <div className="grid gap-4 lg:grid-cols-7">
                        <Card className="lg:col-span-4">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0">
                                <div>
                                    <CardTitle>Recent Ledger Activity</CardTitle>
                                    <CardDescription>Latest corporate disbursements and repayments.</CardDescription>
                                </div>
                                <Button asChild variant="outline" size="sm">
                                    <Link to="/transactions">Full ledger</Link>
                                </Button>
                            </CardHeader>
                            <CardContent>
                                {recentTransactions.length === 0 ? (
                                    <EmptyState
                                        title="No transactions recorded yet"
                                        description="Disburse a loan or log a repayment to populate the ledger."
                                        action={
                                            <Button asChild size="sm">
                                                <Link to="/transactions/create">Record entry</Link>
                                            </Button>
                                        }
                                    />
                                ) : (
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Organization</TableHead>
                                                <TableHead>Type</TableHead>
                                                <TableHead className="text-right">Amount</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {recentTransactions.map((tx) => {
                                                const isPayment = tx.type === 'payment'

                                                return (
                                                    <TableRow key={tx.id}>
                                                        <TableCell>
                                                            <Link
                                                                to={`/customers/${tx.customer_id}`}
                                                                className="font-medium hover:underline"
                                                            >
                                                                {tx.customer_name}
                                                            </Link>
                                                            <p className="text-xs text-muted-foreground">
                                                                {tx.description || 'Loan entry'} · {shortDate(tx.transaction_date)}
                                                            </p>
                                                        </TableCell>
                                                        <TableCell>
                                                            <Badge variant={isPayment ? 'default' : 'secondary'}>
                                                                {isPayment ? 'Repayment' : 'Disbursement'}
                                                            </Badge>
                                                        </TableCell>
                                                        <TableCell
                                                            className={`text-right font-medium tabular-nums ${
                                                                isPayment ? 'text-emerald-600 dark:text-emerald-400' : ''
                                                            }`}
                                                        >
                                                            {isPayment ? '−' : '+'}
                                                            {money(tx.amount)}
                                                        </TableCell>
                                                    </TableRow>
                                                )
                                            })}
                                        </TableBody>
                                    </Table>
                                )}
                            </CardContent>
                        </Card>

                        <Card className="lg:col-span-3">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0">
                                <div>
                                    <CardTitle>Auto-Debit Queue</CardTitle>
                                    <CardDescription>Organizations due for scheduled collection today.</CardDescription>
                                </div>
                                <Button variant="outline" size="sm" disabled={runningQueue} onClick={runAutoPay}>
                                    {runningQueue ? (
                                        <Loader2 className="size-3.5 animate-spin" />
                                    ) : (
                                        <Zap className="size-3.5" />
                                    )}
                                    Run now
                                </Button>
                            </CardHeader>
                            <CardContent>
                                {dueCustomers.length === 0 ? (
                                    <EmptyState
                                        title="No debits due today"
                                        description="All scheduled corporate repayments are up to date."
                                    />
                                ) : (
                                    <div className="flex flex-col gap-2.5">
                                        {dueCustomers.map((org) => {
                                            const directDebitReady = Boolean(
                                                paystackConfigured && org.direct_debit_mandate?.ready_to_charge,
                                            )

                                            return (
                                                <Link
                                                    key={org.id}
                                                    to={`/customers/${org.id}`}
                                                    className="flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50"
                                                >
                                                    <div className="flex min-w-0 items-center gap-2.5">
                                                        <CustomerAvatar name={org.name} size="sm" />
                                                        <div className="min-w-0">
                                                            <p className="truncate text-sm font-medium">{org.name}</p>
                                                            <p className="text-xs text-muted-foreground">
                                                                {org.auto_pay_amount
                                                                    ? `${money(org.auto_pay_amount)} installment`
                                                                    : 'Full balance'}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="shrink-0 text-right">
                                                        <p className="text-sm font-medium tabular-nums">
                                                            {money(org.balance)}
                                                        </p>
                                                        <Badge
                                                            variant={directDebitReady ? 'default' : 'outline'}
                                                            className="mt-1"
                                                        >
                                                            {directDebitReady ? 'Paystack ready' : 'Ledger fallback'}
                                                        </Badge>
                                                    </div>
                                                </Link>
                                            )
                                        })}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </>
            )}
        </AppLayout>
    )
}
