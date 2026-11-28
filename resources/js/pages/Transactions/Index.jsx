import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Plus, Search } from 'lucide-react'
import AppLayout from '@/layouts/AppLayout'
import EmptyState from '@/components/EmptyState'
import LoadingState from '@/components/LoadingState'
import PaginationBar from '@/components/PaginationBar'
import StatCard from '@/components/StatCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useToast } from '@/context/ToastContext'
import { api } from '@/lib/api'
import { money, shortDate } from '@/lib/format'

const TYPE_FILTERS = [
    { id: '', label: 'All entries' },
    { id: 'debt', label: 'Disbursements' },
    { id: 'payment', label: 'Repayments' },
]

export default function TransactionsIndex() {
    const toast = useToast()

    const [rows, setRows] = useState([])
    const [meta, setMeta] = useState(null)
    const [totals, setTotals] = useState({ disbursed: 0, repaid: 0, outstanding: 0, count: 0 })
    const [loading, setLoading] = useState(true)
    const [page, setPage] = useState(1)
    const [typeFilter, setTypeFilter] = useState('')
    const [query, setQuery] = useState('')

    const loadTransactions = useCallback(async () => {
        try {
            const params = new URLSearchParams({ page: String(page) })
            if (typeFilter) {
                params.set('type', typeFilter)
            }
            if (query.trim()) {
                params.set('search', query.trim())
            }

            const res = await api.get(`/api/v1/transactions?${params.toString()}`)
            setRows(res.data ?? [])
            setMeta(res.meta ?? null)
            setTotals(res.totals ?? { disbursed: 0, repaid: 0, outstanding: 0, count: 0 })
        } catch (err) {
            toast.error(err.message || 'Failed to load transactions.')
        } finally {
            setLoading(false)
        }
    }, [page, query, toast, typeFilter])

    useEffect(() => {
        loadTransactions()
    }, [loadTransactions])

    return (
        <AppLayout
            title="Loan Ledger"
            description="Complete principal disbursement and repayment history across all organizations."
            onPortfolioMutated={loadTransactions}
            actions={
                <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" size="sm">
                        <Link to="/transactions/create?type=payment">Record repayment</Link>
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
                <LoadingState label="Loading ledger entries..." />
            ) : (
                <>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                        <StatCard label="Total Disbursed" value={money(totals.disbursed)} />
                        <StatCard label="Total Repaid" value={money(totals.repaid)} />
                        <StatCard label="Net Outstanding" value={money(totals.outstanding)} />
                        <StatCard label="Ledger Entries" value={String(totals.count)} />
                    </div>

                    <Card>
                        <CardHeader className="flex flex-col gap-3">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <CardTitle>Ledger History</CardTitle>
                                    <CardDescription>All recorded corporate loan activity.</CardDescription>
                                </div>
                                <div className="relative w-full sm:w-64">
                                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                                    <Input
                                        className="pl-8"
                                        placeholder="Search organization or note..."
                                        value={query}
                                        onChange={(e) => {
                                            setQuery(e.target.value)
                                            setPage(1)
                                        }}
                                    />
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                                {TYPE_FILTERS.map((item) => (
                                    <Button
                                        key={item.id || 'all'}
                                        type="button"
                                        size="sm"
                                        variant={typeFilter === item.id ? 'default' : 'outline'}
                                        className="h-7 px-2.5 text-xs"
                                        onClick={() => {
                                            setTypeFilter(item.id)
                                            setPage(1)
                                        }}
                                    >
                                        {item.label}
                                    </Button>
                                ))}
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {rows.length === 0 ? (
                                <EmptyState
                                    title="No transactions found"
                                    description="Disburse a loan or record a repayment."
                                    action={
                                        <Button asChild size="sm">
                                            <Link to="/transactions/create">New entry</Link>
                                        </Button>
                                    }
                                />
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Organization</TableHead>
                                            <TableHead>Type</TableHead>
                                            <TableHead>Description</TableHead>
                                            <TableHead className="text-right">Amount</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {rows.map((tx) => {
                                            const isPayment = tx.type === 'payment'

                                            return (
                                                <TableRow key={tx.id}>
                                                    <TableCell className="text-muted-foreground">
                                                        {shortDate(tx.transaction_date)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Link
                                                            to={`/customers/${tx.customer_id}`}
                                                            className="font-medium hover:underline"
                                                        >
                                                            {tx.customer_name}
                                                        </Link>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant={isPayment ? 'default' : 'secondary'}>
                                                            {tx.label}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-muted-foreground">
                                                        {tx.description || '—'}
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

                            <PaginationBar meta={meta} onPageChange={setPage} />
                        </CardContent>
                    </Card>
                </>
            )}
        </AppLayout>
    )
}
