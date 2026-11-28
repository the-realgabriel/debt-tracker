import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowUpRight, CreditCard, Landmark, Pencil, Plus, RefreshCw, Wallet, Zap } from 'lucide-react'
import AppLayout from '@/layouts/AppLayout'
import CreditRiskCard from '@/components/CreditRiskCard'
import EmptyState from '@/components/EmptyState'
import LoadingState from '@/components/LoadingState'
import PaginationBar from '@/components/PaginationBar'
import StatCard from '@/components/StatCard'
import { ChargeStatusBadge, MandateStatusBadge } from '@/components/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { api } from '@/lib/api'
import { money, shortDate } from '@/lib/format'

export default function CustomersShow() {
    const { customerId } = useParams()
    const [searchParams, setSearchParams] = useSearchParams()
    const navigate = useNavigate()
    const { refreshSession } = useAuth()
    const toast = useToast()

    const [customer, setCustomer] = useState(null)
    const [transactions, setTransactions] = useState({ data: [], meta: null })
    const [directDebitCharges, setDirectDebitCharges] = useState([])
    const [financialRecords, setFinancialRecords] = useState([])
    const [loading, setLoading] = useState(true)
    const [page, setPage] = useState(1)

    const [showBankForm, setShowBankForm] = useState(false)
    const [banks, setBanks] = useState([])
    const [banksLoading, setBanksLoading] = useState(false)
    const [bankCode, setBankCode] = useState('')
    const [accountNumber, setAccountNumber] = useState('')
    const [street, setStreet] = useState('')
    const [city, setCity] = useState('')
    const [stateName, setStateName] = useState('')
    const [busyAction, setBusyAction] = useState(null)
    const [customChargeAmount, setCustomChargeAmount] = useState('')

    const loadCustomer = useCallback(
        async (targetPage = page) => {
            try {
                const res = await api.get(`/api/v1/customers/${customerId}?page=${targetPage}`)
                setCustomer(res.data)
                setTransactions(res.transactions ?? { data: [], meta: null })
                setDirectDebitCharges(res.direct_debit_charges ?? [])
                setFinancialRecords(res.financial_records ?? [])
                setStreet((prev) => prev || res.data.address_street || '')
                setCity((prev) => prev || res.data.address_city || '')
                setStateName((prev) => prev || res.data.address_state || '')
            } catch (err) {
                toast.error(err.message || 'Organization not found.')
                navigate('/customers', { replace: true })
            } finally {
                setLoading(false)
            }
        },
        [customerId, navigate, page, toast],
    )

    useEffect(() => {
        loadCustomer(page)
    }, [loadCustomer, page])

    useEffect(() => {
        const callbackStatus = searchParams.get('dd_callback')
        if (!callbackStatus) {
            return
        }

        if (callbackStatus === 'active') {
            toast.success('Direct debit mandate is now active.')
        } else if (callbackStatus === 'pending') {
            toast.info('Authorization received and awaiting Paystack activation.')
        } else {
            toast.error('Could not verify Paystack Direct Debit mandate.')
        }

        const next = new URLSearchParams(searchParams)
        next.delete('dd_callback')
        setSearchParams(next, { replace: true })
    }, [searchParams, setSearchParams, toast])

    const mandate = customer?.direct_debit_mandate
    const mandateBase = `/api/v1/customers/${customerId}/direct-debit`
    const hasBalance = Number(customer?.balance ?? 0) > 0
    const canCharge = Boolean(mandate && mandate.status === 'active' && mandate.ready_to_charge && hasBalance)
    const maskedAccount = mandate?.account_number ? `•••• ${mandate.account_number.slice(-4)}` : '—'

    const openBankForm = () => {
        setShowBankForm((current) => !current)

        if (banks.length === 0 && !banksLoading) {
            setBanksLoading(true)
            api.get('/api/v1/direct-debit/banks')
                .then((res) => setBanks(res.banks ?? []))
                .catch(() => {})
                .finally(() => setBanksLoading(false))
        }
    }

    const startHostedMandate = async () => {
        setBusyAction('init-hosted')
        try {
            const res = await api.post(`${mandateBase}/initialize`, { use_hosted_url: true })
            toast.success(res.message || 'Direct debit authorization initialized.')
            if (res.redirect_url) {
                toast.setRedirectBannerUrl(res.redirect_url)
            }
            await Promise.all([loadCustomer(page), refreshSession()])
        } catch (err) {
            toast.error(err.message || 'Failed to initialize Direct Debit.')
        } finally {
            setBusyAction(null)
        }
    }

    const submitAccountMandate = async (event) => {
        event.preventDefault()

        if (!bankCode || !accountNumber || !street || !city || !stateName) {
            return
        }

        setBusyAction('init-account')
        try {
            const res = await api.post(`${mandateBase}/initialize`, {
                use_hosted_url: false,
                account: { bank_code: bankCode, number: accountNumber },
                address: { street, city, state: stateName },
            })
            toast.success(res.message || 'Direct debit authorization initialized.')
            if (res.redirect_url) {
                toast.setRedirectBannerUrl(res.redirect_url)
            }
            setShowBankForm(false)
            await Promise.all([loadCustomer(page), refreshSession()])
        } catch (err) {
            toast.error(err.message || 'Failed to initialize Direct Debit.')
        } finally {
            setBusyAction(null)
        }
    }

    const verifyMandate = async () => {
        setBusyAction('verify-mandate')
        try {
            const res = await api.post(`${mandateBase}/${mandate.id}/verify`, {})
            toast.success(res.message || 'Mandate verified.')
            await Promise.all([loadCustomer(page), refreshSession()])
        } catch (err) {
            toast.error(err.message || 'Verification failed.')
        } finally {
            setBusyAction(null)
        }
    }

    const triggerActivation = async () => {
        setBusyAction('activation')
        try {
            const res = await api.post(`${mandateBase}/${mandate.id}/activation-charge`, {})
            toast.success(res.message || 'Activation charge triggered.')
            await loadCustomer(page)
        } catch (err) {
            toast.error(err.message || 'Could not trigger activation charge.')
        } finally {
            setBusyAction(null)
        }
    }

    const chargeMandate = async () => {
        if (!canCharge) {
            return
        }

        const payload = customChargeAmount ? { amount: Number(customChargeAmount) } : {}
        const label = customChargeAmount ? money(customChargeAmount) : 'due installment / balance'

        if (!window.confirm(`Debit ${label} from this organization's linked Paystack bank account now?`)) {
            return
        }

        setBusyAction('charge')
        try {
            const res = await api.post(`${mandateBase}/${mandate.id}/charge`, payload)
            toast.success(res.message || 'Charge processed.')
            setCustomChargeAmount('')
            await Promise.all([loadCustomer(page), refreshSession()])
        } catch (err) {
            toast.error(err.message || 'Direct debit charge failed.')
            await loadCustomer(page)
        } finally {
            setBusyAction(null)
        }
    }

    const deactivateMandate = async () => {
        if (!window.confirm('Deactivate this direct debit mandate?')) {
            return
        }

        setBusyAction('deactivate')
        try {
            const res = await api.delete(`${mandateBase}/${mandate.id}`)
            toast.success(res.message || 'Mandate deactivated.')
            await Promise.all([loadCustomer(page), refreshSession()])
        } catch (err) {
            toast.error(err.message || 'Could not deactivate mandate.')
        } finally {
            setBusyAction(null)
        }
    }

    const verifyCharge = async (chargeId) => {
        setBusyAction(`verify-charge-${chargeId}`)
        try {
            const res = await api.post(`${mandateBase}/charges/${chargeId}/verify`, {})
            toast.success(res.message || 'Charge verified.')
            await Promise.all([loadCustomer(page), refreshSession()])
        } catch (err) {
            toast.error(err.message || 'Could not verify charge.')
        } finally {
            setBusyAction(null)
        }
    }

    const removeEntry = async (id) => {
        if (!window.confirm('Delete this ledger entry?')) {
            return
        }

        try {
            const res = await api.delete(`/api/v1/transactions/${id}`)
            toast.success(res.message || 'Entry removed.')
            await Promise.all([loadCustomer(page), refreshSession()])
        } catch (err) {
            toast.error(err.message || 'Could not delete entry.')
        }
    }

    return (
        <AppLayout
            title={customer?.name || 'Organization'}
            description={
                customer
                    ? [customer.industry, customer.registration_number, customer.contact_person]
                          .filter(Boolean)
                          .join(' · ') || customer.email
                    : null
            }
            backHref="/customers"
            backLabel="Organizations"
            onPortfolioMutated={() => loadCustomer(page)}
            actions={
                customer && (
                    <div className="flex flex-wrap gap-2">
                        <Button asChild variant="outline" size="sm">
                            <Link to={`/transactions/create?customer_id=${customer.id}&type=payment`}>
                                <Wallet className="size-4" />
                                Log repayment
                            </Link>
                        </Button>
                        <Button asChild size="sm">
                            <Link to={`/transactions/create?customer_id=${customer.id}&type=debt`}>
                                <Plus className="size-4" />
                                Disburse loan
                            </Link>
                        </Button>
                        <Button asChild variant="outline" size="icon-sm" aria-label="Edit organization">
                            <Link to={`/customers/${customer.id}/edit`}>
                                <Pencil className="size-4" />
                            </Link>
                        </Button>
                    </div>
                )
            }
        >
            {loading || !customer ? (
                <LoadingState label="Loading organization profile..." />
            ) : (
                <>
                    <div className="grid gap-4 md:grid-cols-3">
                        <StatCard
                            label="Outstanding Principal"
                            value={money(customer.balance)}
                            progress={customer.utilization_pct}
                            hint={
                                customer.credit_limit
                                    ? `Facility limit: ${money(customer.credit_limit)} (${customer.utilization_pct ?? 0}% used)`
                                    : 'No facility limit set'
                            }
                        />
                        <StatCard
                            label="Auto-Debit Schedule"
                            value={customer.auto_pay_enabled ? `Day ${customer.auto_pay_day}` : 'Manual'}
                            hint={
                                customer.auto_pay_enabled
                                    ? customer.auto_pay_amount
                                        ? `${money(customer.auto_pay_amount)} per monthly cycle`
                                        : 'Collects full outstanding balance'
                                    : 'Automatic monthly debit disabled'
                            }
                        />
                        <StatCard
                            label="Direct Debit Mandate"
                            value={mandate ? mandate.status : 'Not linked'}
                            hint={
                                mandate?.bank_name
                                    ? `${mandate.bank_name} · ${maskedAccount}`
                                    : 'Paystack NGN Direct Debit'
                            }
                        />
                    </div>

                    <div className="grid gap-4 lg:grid-cols-2">
                        <Card>
                            <CardHeader className="flex flex-row items-start justify-between space-y-0">
                                <div>
                                    <CardTitle>Paystack Direct Debit</CardTitle>
                                    <CardDescription>
                                        Corporate bank mandate for automated loan repayments.
                                    </CardDescription>
                                </div>
                                {mandate && <MandateStatusBadge status={mandate.status} />}
                            </CardHeader>
                            <CardContent className="space-y-4">
                                {!mandate ? (
                                    <>
                                        <EmptyState
                                            title="No bank mandate linked"
                                            description={
                                                customer.email
                                                    ? 'Authorize via Paystack hosted checkout or pre-fill corporate NUBAN details.'
                                                    : 'Add a treasury email address before initializing Paystack Direct Debit.'
                                            }
                                            action={
                                                customer.email ? (
                                                    <div className="flex flex-wrap justify-center gap-2">
                                                        <Button
                                                            size="sm"
                                                            disabled={busyAction === 'init-hosted'}
                                                            onClick={startHostedMandate}
                                                        >
                                                            <CreditCard className="size-4" />
                                                            {busyAction === 'init-hosted'
                                                                ? 'Initializing...'
                                                                : 'Authorize via Paystack'}
                                                        </Button>
                                                        <Button variant="outline" size="sm" onClick={openBankForm}>
                                                            <Landmark className="size-4" />
                                                            {showBankForm ? 'Hide bank form' : 'Enter bank account'}
                                                        </Button>
                                                    </div>
                                                ) : (
                                                    <Button asChild size="sm" variant="outline">
                                                        <Link to={`/customers/${customer.id}/edit`}>Add email</Link>
                                                    </Button>
                                                )
                                            }
                                        />

                                        {showBankForm && customer.email && (
                                            <form
                                                onSubmit={submitAccountMandate}
                                                className="space-y-3 rounded-lg border p-4"
                                            >
                                                <div className="grid gap-3 sm:grid-cols-2">
                                                    <div className="space-y-1">
                                                        <Label>Bank</Label>
                                                        {banks.length > 0 ? (
                                                            <Select value={bankCode} onValueChange={setBankCode}>
                                                                <SelectTrigger className="w-full">
                                                                    <SelectValue placeholder="Choose bank" />
                                                                </SelectTrigger>
                                                                <SelectContent>
                                                                    {banks.map((bank) => (
                                                                        <SelectItem
                                                                            key={bank.code}
                                                                            value={String(bank.code)}
                                                                        >
                                                                            {bank.name}
                                                                        </SelectItem>
                                                                    ))}
                                                                </SelectContent>
                                                            </Select>
                                                        ) : (
                                                            <Input
                                                                placeholder={
                                                                    banksLoading
                                                                        ? 'Loading banks...'
                                                                        : 'Bank code (e.g. 058)'
                                                                }
                                                                value={bankCode}
                                                                onChange={(e) => setBankCode(e.target.value)}
                                                                required
                                                            />
                                                        )}
                                                    </div>
                                                    <div className="space-y-1">
                                                        <Label>Account number</Label>
                                                        <Input
                                                            placeholder="0123456789"
                                                            maxLength={10}
                                                            value={accountNumber}
                                                            onChange={(e) => setAccountNumber(e.target.value)}
                                                            required
                                                        />
                                                    </div>
                                                </div>
                                                <div className="grid gap-3 sm:grid-cols-3">
                                                    <Input
                                                        placeholder="Street"
                                                        value={street}
                                                        onChange={(e) => setStreet(e.target.value)}
                                                        required
                                                    />
                                                    <Input
                                                        placeholder="City"
                                                        value={city}
                                                        onChange={(e) => setCity(e.target.value)}
                                                        required
                                                    />
                                                    <Input
                                                        placeholder="State"
                                                        value={stateName}
                                                        onChange={(e) => setStateName(e.target.value)}
                                                        required
                                                    />
                                                </div>
                                                <Button
                                                    type="submit"
                                                    size="sm"
                                                    disabled={busyAction === 'init-account'}
                                                >
                                                    {busyAction === 'init-account'
                                                        ? 'Initializing...'
                                                        : 'Initialize mandate'}
                                                </Button>
                                            </form>
                                        )}
                                    </>
                                ) : (
                                    <div className="space-y-4">
                                        <div className="grid grid-cols-2 gap-3 text-sm">
                                            <div className="rounded-lg border bg-muted/30 p-3">
                                                <p className="text-xs text-muted-foreground">Bank</p>
                                                <p className="mt-1 font-medium">{mandate.bank_name || 'Pending'}</p>
                                                <p className="font-mono text-xs text-muted-foreground">
                                                    {maskedAccount}
                                                </p>
                                            </div>
                                            <div className="rounded-lg border bg-muted/30 p-3">
                                                <p className="text-xs text-muted-foreground">Readiness</p>
                                                <p className="mt-1 font-medium">
                                                    {mandate.status !== 'active'
                                                        ? 'Awaiting activation'
                                                        : mandate.ready_to_charge
                                                            ? 'Ready to charge'
                                                            : '6-hour cooldown'}
                                                </p>
                                                <p className="text-xs text-muted-foreground">
                                                    {shortDate(mandate.authorized_at?.slice(0, 10))}
                                                </p>
                                            </div>
                                        </div>

                                        {mandate.status === 'active' && hasBalance && (
                                            <div className="flex flex-wrap items-end gap-2 rounded-lg border p-3">
                                                <div className="min-w-40 flex-1 space-y-1">
                                                    <Label htmlFor="custom_charge_amount" className="text-xs">
                                                        Debit amount (optional, defaults to scheduled/full)
                                                    </Label>
                                                    <Input
                                                        id="custom_charge_amount"
                                                        type="number"
                                                        step="0.01"
                                                        min="0.01"
                                                        placeholder={money(customer.balance)}
                                                        value={customChargeAmount}
                                                        onChange={(e) => setCustomChargeAmount(e.target.value)}
                                                    />
                                                </div>
                                                <Button
                                                    size="sm"
                                                    disabled={!canCharge || busyAction === 'charge'}
                                                    onClick={chargeMandate}
                                                >
                                                    {busyAction === 'charge' ? 'Charging...' : 'Debit account'}
                                                </Button>
                                            </div>
                                        )}

                                        <div className="flex flex-wrap gap-2">
                                            {mandate.status === 'pending' && mandate.redirect_url && (
                                                <Button asChild size="sm">
                                                    <a href={mandate.redirect_url} target="_blank" rel="noreferrer">
                                                        Open Paystack link
                                                        <ArrowUpRight className="size-3.5" />
                                                    </a>
                                                </Button>
                                            )}
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                disabled={busyAction === 'verify-mandate'}
                                                onClick={verifyMandate}
                                            >
                                                <RefreshCw className="size-3.5" />
                                                {busyAction === 'verify-mandate' ? 'Verifying...' : 'Verify'}
                                            </Button>
                                            {(mandate.status === 'pending' || mandate.status === 'created') && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    disabled={busyAction === 'activation'}
                                                    onClick={triggerActivation}
                                                >
                                                    <Zap className="size-3.5" />
                                                    Trigger activation
                                                </Button>
                                            )}
                                            {mandate.authorization_code && (
                                                <Button
                                                    variant="destructive"
                                                    size="sm"
                                                    disabled={busyAction === 'deactivate'}
                                                    onClick={deactivateMandate}
                                                >
                                                    Deactivate
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        <CreditRiskCard
                            customer={customer}
                            financialRecords={financialRecords}
                            onMutated={async () => {
                                await Promise.all([loadCustomer(page), refreshSession()])
                            }}
                        />
                    </div>

                    {directDebitCharges.length > 0 && (
                        <Card>
                            <CardHeader>
                                <CardTitle>Direct Debit Charges</CardTitle>
                                <CardDescription>Recent Paystack charge attempts on this organization.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Reference</TableHead>
                                            <TableHead>Status</TableHead>
                                            <TableHead>Gateway Response</TableHead>
                                            <TableHead className="text-right">Amount</TableHead>
                                            <TableHead className="text-right">Action</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {directDebitCharges.map((charge) => (
                                            <TableRow key={charge.id}>
                                                <TableCell className="text-muted-foreground">
                                                    {shortDate((charge.paid_at || charge.created_at)?.slice(0, 10))}
                                                </TableCell>
                                                <TableCell className="font-mono text-xs">{charge.reference}</TableCell>
                                                <TableCell>
                                                    <ChargeStatusBadge status={charge.status} />
                                                </TableCell>
                                                <TableCell className="text-muted-foreground">
                                                    {charge.gateway_response || '—'}
                                                </TableCell>
                                                <TableCell className="text-right font-medium tabular-nums">
                                                    {money(charge.amount)}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    {charge.status === 'pending' ? (
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            disabled={busyAction === `verify-charge-${charge.id}`}
                                                            onClick={() => verifyCharge(charge.id)}
                                                        >
                                                            Verify
                                                        </Button>
                                                    ) : (
                                                        '—'
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    )}

                    <Card>
                        <CardHeader>
                            <CardTitle>Loan Ledger</CardTitle>
                            <CardDescription>{transactions.meta?.total ?? 0} recorded entries.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {transactions.data.length === 0 ? (
                                <EmptyState
                                    title="No entries yet"
                                    description="Disburse a loan or record a repayment for this organization."
                                    action={
                                        <Button asChild size="sm">
                                            <Link to={`/transactions/create?customer_id=${customer.id}&type=debt`}>
                                                Disburse loan
                                            </Link>
                                        </Button>
                                    }
                                />
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Type</TableHead>
                                            <TableHead>Description</TableHead>
                                            <TableHead className="text-right">Amount</TableHead>
                                            <TableHead className="text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {transactions.data.map((tx) => {
                                            const isPayment = tx.type === 'payment'

                                            return (
                                                <TableRow key={tx.id}>
                                                    <TableCell className="text-muted-foreground">
                                                        {shortDate(tx.transaction_date)}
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
                                                    <TableCell className="text-right">
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => removeEntry(tx.id)}
                                                        >
                                                            Delete
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            )
                                        })}
                                    </TableBody>
                                </Table>
                            )}

                            <PaginationBar meta={transactions.meta} onPageChange={setPage} />
                        </CardContent>
                    </Card>
                </>
            )}
        </AppLayout>
    )
}
