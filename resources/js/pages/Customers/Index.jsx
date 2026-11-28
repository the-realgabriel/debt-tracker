import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Plus, Search } from 'lucide-react'
import AppLayout from '@/layouts/AppLayout'
import CustomerAvatar from '@/components/CustomerAvatar'
import EmptyState from '@/components/EmptyState'
import LoadingState from '@/components/LoadingState'
import StatCard from '@/components/StatCard'
import { MandateStatusBadge } from '@/components/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useToast } from '@/context/ToastContext'
import { api } from '@/lib/api'
import { money } from '@/lib/format'

const FILTERS = [
    { id: 'all', label: 'All' },
    { id: 'owing', label: 'Active balance' },
    { id: 'mandate', label: 'Direct Debit active' },
    { id: 'missing_docs', label: 'Missing statements' },
]

export default function CustomersIndex() {
    const toast = useToast()
    const [customers, setCustomers] = useState([])
    const [loading, setLoading] = useState(true)
    const [query, setQuery] = useState('')
    const [filter, setFilter] = useState('all')

    const loadCustomers = useCallback(async () => {
        try {
            const res = await api.get('/api/v1/customers')
            setCustomers(res.data ?? [])
        } catch (err) {
            toast.error(err.message || 'Failed to load organizations.')
        } finally {
            setLoading(false)
        }
    }, [toast])

    useEffect(() => {
        loadCustomers()
    }, [loadCustomers])

    const withBalance = customers.filter((org) => Number(org.balance) > 0).length
    const mandateLinked = customers.filter((org) => org.direct_debit_mandate?.status === 'active').length
    const financialsReady = customers.filter((org) => Number(org.financial_records_count ?? 0) > 0).length

    const visible = useMemo(() => {
        const search = query.trim().toLowerCase()

        return customers.filter((org) => {
            if (filter === 'owing' && Number(org.balance) <= 0) {
                return false
            }
            if (filter === 'mandate' && org.direct_debit_mandate?.status !== 'active') {
                return false
            }
            if (filter === 'missing_docs' && Number(org.financial_records_count ?? 0) > 0) {
                return false
            }

            if (!search) {
                return true
            }

            return [org.name, org.industry, org.registration_number, org.email]
                .some((v) => v?.toLowerCase().includes(search))
        })
    }, [customers, filter, query])

    return (
        <AppLayout
            title="Organizations"
            description="Corporate borrowers, Paystack Direct Debit mandates, and ML financial statements."
            onPortfolioMutated={loadCustomers}
            actions={
                <Button asChild size="sm">
                    <Link to="/customers/create">
                        <Plus className="size-4" />
                        Onboard organization
                    </Link>
                </Button>
            }
        >
            {loading ? (
                <LoadingState label="Loading organizations..." />
            ) : (
                <>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                        <StatCard label="Total Organizations" value={String(customers.length)} />
                        <StatCard label="Active Facilities" value={String(withBalance)} />
                        <StatCard label="Direct Debit Active" value={String(mandateLinked)} />
                        <StatCard label="Financials Uploaded" value={String(financialsReady)} />
                    </div>

                    <Card>
                        <CardHeader className="flex flex-col gap-3">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <CardTitle>Corporate Directory</CardTitle>
                                    <CardDescription>
                                        Select an organization to inspect its ledger, mandate status, and ML risk files.
                                    </CardDescription>
                                </div>
                                <div className="relative w-full sm:w-64">
                                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                                    <Input
                                        className="pl-8"
                                        placeholder="Search organizations..."
                                        value={query}
                                        onChange={(e) => setQuery(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                                {FILTERS.map((item) => (
                                    <Button
                                        key={item.id}
                                        type="button"
                                        size="sm"
                                        variant={filter === item.id ? 'default' : 'outline'}
                                        className="h-7 px-2.5 text-xs"
                                        onClick={() => setFilter(item.id)}
                                    >
                                        {item.label}
                                    </Button>
                                ))}
                            </div>
                        </CardHeader>
                        <CardContent>
                            {visible.length === 0 ? (
                                <EmptyState
                                    title="No matching organizations"
                                    description="Adjust your search filter or onboard a new corporate borrower."
                                    action={
                                        <Button asChild size="sm">
                                            <Link to="/customers/create">Onboard organization</Link>
                                        </Button>
                                    }
                                />
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Organization</TableHead>
                                            <TableHead>Direct Debit</TableHead>
                                            <TableHead>Financials</TableHead>
                                            <TableHead className="text-right">Outstanding</TableHead>
                                            <TableHead className="text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {visible.map((org) => (
                                            <TableRow key={org.id}>
                                                <TableCell>
                                                    <div className="flex items-center gap-2.5">
                                                        <CustomerAvatar name={org.name} size="sm" />
                                                        <div className="min-w-0">
                                                            <Link
                                                                to={`/customers/${org.id}`}
                                                                className="font-medium hover:underline"
                                                            >
                                                                {org.name}
                                                            </Link>
                                                            <p className="text-xs text-muted-foreground">
                                                                {[org.industry, org.registration_number]
                                                                    .filter(Boolean)
                                                                    .join(' · ') || org.email || '—'}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    {org.direct_debit_mandate ? (
                                                        <MandateStatusBadge status={org.direct_debit_mandate.status} />
                                                    ) : (
                                                        <Badge variant="outline">Not linked</Badge>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-muted-foreground">
                                                    {org.financial_records_count ?? 0} file(s)
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <p className="font-medium tabular-nums">{money(org.balance)}</p>
                                                    {org.utilization_pct !== null && (
                                                        <p className="text-[11px] text-muted-foreground">
                                                            {org.utilization_pct}% utilized
                                                        </p>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="inline-flex items-center gap-1">
                                                        <Button asChild variant="ghost" size="sm">
                                                            <Link to={`/customers/${org.id}`}>View</Link>
                                                        </Button>
                                                        <Button asChild variant="outline" size="sm">
                                                            <Link to={`/transactions/create?customer_id=${org.id}&type=payment`}>
                                                                Repay
                                                            </Link>
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                        </CardContent>
                    </Card>
                </>
            )}
        </AppLayout>
    )
}
