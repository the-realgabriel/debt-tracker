import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import AppLayout from '@/layouts/AppLayout'
import LoadingState from '@/components/LoadingState'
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
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { ApiError, api } from '@/lib/api'
import { money } from '@/lib/format'

function FieldError({ message }) {
    if (!message) {
        return null
    }

    return <p className="text-xs text-destructive">{message}</p>
}

export default function TransactionsCreate() {
    const [searchParams] = useSearchParams()
    const navigate = useNavigate()
    const { refreshSession } = useAuth()
    const toast = useToast()

    const initialType = searchParams.get('type') === 'payment' ? 'payment' : 'debt'
    const initialCustomerId = searchParams.get('customer_id') || ''
    const today = new Date().toISOString().slice(0, 10)

    const [customers, setCustomers] = useState([])
    const [loading, setLoading] = useState(true)
    const [processing, setProcessing] = useState(false)
    const [errors, setErrors] = useState({})

    const [customerId, setCustomerId] = useState(initialCustomerId)
    const [type, setType] = useState(initialType)
    const [amount, setAmount] = useState('')
    const [description, setDescription] = useState('')
    const [transactionDate, setTransactionDate] = useState(today)

    useEffect(() => {
        api.get('/api/v1/customers')
            .then((res) => setCustomers(res.data ?? []))
            .catch(() => toast.error('Could not load organizations.'))
            .finally(() => setLoading(false))
    }, [toast])

    const selectedCustomer = customers.find((c) => String(c.id) === String(customerId)) ?? null
    const currentBalance = Number(selectedCustomer?.balance ?? 0)

    const submit = async (event) => {
        event.preventDefault()
        setProcessing(true)
        setErrors({})

        try {
            const res = await api.post('/api/v1/transactions', {
                customer_id: customerId ? Number(customerId) : '',
                type,
                amount: amount === '' ? '' : Number(amount),
                description,
                transaction_date: transactionDate,
            })
            toast.success(res.message || 'Entry recorded.')
            await refreshSession()
            navigate(customerId ? `/customers/${customerId}` : '/transactions')
        } catch (err) {
            if (err instanceof ApiError) {
                setErrors(err.fieldErrors())
            } else {
                toast.error('Could not save entry.')
            }
        } finally {
            setProcessing(false)
        }
    }

    return (
        <AppLayout
            title={type === 'payment' ? 'Record Repayment' : 'Disburse Loan'}
            description="Log a corporate principal disbursement or repayment into the ledger."
            backHref={selectedCustomer ? `/customers/${selectedCustomer.id}` : '/transactions'}
            backLabel={selectedCustomer ? selectedCustomer.name : 'Loan Ledger'}
        >
            {loading ? (
                <LoadingState label="Loading organizations..." />
            ) : (
                <Card className="max-w-xl">
                    <CardHeader>
                        <CardTitle>Loan Ledger Entry</CardTitle>
                        <CardDescription>Choose the organization, entry type, and NGN amount.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={submit} className="space-y-4">
                            <div className="space-y-1.5">
                                <Label>Entry type</Label>
                                <div className="flex gap-2">
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant={type === 'debt' ? 'default' : 'outline'}
                                        onClick={() => setType('debt')}
                                    >
                                        Loan disbursed
                                    </Button>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant={type === 'payment' ? 'default' : 'outline'}
                                        onClick={() => setType('payment')}
                                    >
                                        Repayment received
                                    </Button>
                                </div>
                                <FieldError message={errors.type} />
                            </div>

                            <div className="space-y-1.5">
                                <Label>Organization</Label>
                                <Select
                                    value={String(customerId)}
                                    onValueChange={(value) => {
                                        setCustomerId(value)
                                        setErrors((prev) => ({ ...prev, customer_id: undefined }))
                                    }}
                                >
                                    <SelectTrigger className="w-full">
                                        <SelectValue placeholder="Choose organization" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {customers.map((customer) => (
                                            <SelectItem key={customer.id} value={String(customer.id)}>
                                                {customer.name} · {money(customer.balance)}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <FieldError message={errors.customer_id} />
                            </div>

                            {selectedCustomer && (
                                <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2 text-xs">
                                    <span className="text-muted-foreground">Current outstanding balance</span>
                                    <span className="font-semibold tabular-nums">{money(currentBalance)}</span>
                                </div>
                            )}

                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between">
                                        <Label htmlFor="amount">Amount (NGN)</Label>
                                        {selectedCustomer && type === 'payment' && currentBalance > 0 && (
                                            <button
                                                type="button"
                                                className="text-xs font-medium underline underline-offset-4"
                                                onClick={() => setAmount(currentBalance.toFixed(2))}
                                            >
                                                Pay full
                                            </button>
                                        )}
                                    </div>
                                    <Input
                                        id="amount"
                                        type="number"
                                        step="0.01"
                                        min="0.01"
                                        value={amount}
                                        onChange={(e) => {
                                            setAmount(e.target.value)
                                            setErrors((prev) => ({ ...prev, amount: undefined }))
                                        }}
                                    />
                                    <FieldError message={errors.amount} />
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="transaction_date">Date</Label>
                                    <Input
                                        id="transaction_date"
                                        type="date"
                                        value={transactionDate}
                                        onChange={(e) => setTransactionDate(e.target.value)}
                                    />
                                    <FieldError message={errors.transaction_date} />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="description">Description (optional)</Label>
                                <Input
                                    id="description"
                                    placeholder={type === 'payment' ? 'Monthly principal repayment' : 'Working capital tranche'}
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                />
                                <FieldError message={errors.description} />
                            </div>

                            <div className="flex gap-2">
                                <Button type="submit" disabled={processing}>
                                    {processing ? 'Saving...' : 'Save entry'}
                                </Button>
                                <Button asChild variant="outline">
                                    <Link to={selectedCustomer ? `/customers/${selectedCustomer.id}` : '/transactions'}>
                                        Cancel
                                    </Link>
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>
            )}
        </AppLayout>
    )
}
