import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Upload } from 'lucide-react'
import AppLayout from '@/layouts/AppLayout'
import { INDUSTRIES } from '@/components/CustomerForm'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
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
import { formatBytes } from '@/lib/format'

const DOCUMENT_TYPES = [
    { value: 'bank_statement', label: 'Bank statement' },
    { value: 'audited_financials', label: 'Audited financials' },
    { value: 'cashflow_statement', label: 'Cashflow statement' },
    { value: 'tax_clearance', label: 'Tax & filing record' },
]

function FieldError({ message }) {
    if (!message) {
        return null
    }

    return <p className="text-xs text-destructive">{message}</p>
}

export default function CustomersCreate() {
    const navigate = useNavigate()
    const { paystackConfigured, refreshSession } = useAuth()
    const toast = useToast()
    const fileInputRef = useRef(null)

    const [step, setStep] = useState(1)
    const [banks, setBanks] = useState([])
    const [banksLoading, setBanksLoading] = useState(false)
    const [processing, setProcessing] = useState(false)
    const [errors, setErrors] = useState({})

    const [data, setData] = useState({
        name: '',
        registration_number: '',
        industry: '',
        contact_person: '',
        email: '',
        phone: '',
        credit_limit: '',
        address_street: '',
        address_city: '',
        address_state: '',
        auto_pay_enabled: true,
        auto_pay_day: '25',
        auto_pay_amount: '',
        initialize_direct_debit: paystackConfigured,
        direct_debit_mode: 'hosted',
        bank_code: '',
        account_number: '',
        financial_record: null,
        financial_document_type: 'bank_statement',
        financial_period_label: '',
        financial_notes: '',
    })

    const setField = (key, value) => {
        setData((prev) => ({ ...prev, [key]: value }))
        setErrors((prev) => ({ ...prev, [key]: undefined }))
    }

    useEffect(() => {
        if (
            step === 2 &&
            data.initialize_direct_debit &&
            data.direct_debit_mode === 'account' &&
            paystackConfigured &&
            banks.length === 0 &&
            !banksLoading
        ) {
            setBanksLoading(true)
            api.get('/api/v1/direct-debit/banks')
                .then((res) => setBanks(res.banks ?? []))
                .catch(() => {})
                .finally(() => setBanksLoading(false))
        }
    }, [step, data.initialize_direct_debit, data.direct_debit_mode, paystackConfigured, banks.length, banksLoading])

    const submit = async (event) => {
        event.preventDefault()
        setProcessing(true)
        setErrors({})

        const formData = new FormData()
        const scalarKeys = [
            'name',
            'registration_number',
            'industry',
            'contact_person',
            'email',
            'phone',
            'credit_limit',
            'address_street',
            'address_city',
            'address_state',
            'auto_pay_day',
            'auto_pay_amount',
            'direct_debit_mode',
            'bank_code',
            'account_number',
            'financial_document_type',
            'financial_period_label',
            'financial_notes',
        ]

        for (const key of scalarKeys) {
            if (data[key] !== '' && data[key] !== null && data[key] !== undefined) {
                formData.append(key, String(data[key]))
            }
        }

        formData.append('auto_pay_enabled', data.auto_pay_enabled ? '1' : '0')
        formData.append('initialize_direct_debit', data.initialize_direct_debit ? '1' : '0')

        if (data.financial_record) {
            formData.append('financial_record', data.financial_record)
        }

        try {
            const res = await api.post('/api/v1/customers', formData)
            toast.success(res.message || 'Organization onboarded.')
            if (res.warnings?.length) {
                res.warnings.forEach((warning) => toast.error(warning, 'Direct Debit Notice'))
            }
            if (res.direct_debit_redirect_url) {
                toast.setRedirectBannerUrl(res.direct_debit_redirect_url)
            }
            await refreshSession()
            navigate(`/customers/${res.data.id}`)
        } catch (err) {
            if (err instanceof ApiError) {
                const fieldErrs = err.fieldErrors()
                setErrors(fieldErrs)
                if (fieldErrs.name || fieldErrs.email || fieldErrs.auto_pay_day) {
                    setStep(1)
                } else if (fieldErrs.bank_code || fieldErrs.account_number) {
                    setStep(2)
                }
            } else {
                toast.error('Could not onboard organization.')
            }
        } finally {
            setProcessing(false)
        }
    }

    return (
        <AppLayout
            title="Onboard Organization"
            description="Register a corporate borrower, initialize Paystack Direct Debit, and attach ML financial records."
            backHref="/customers"
            backLabel="Organizations"
        >
            <div className="flex flex-wrap gap-2">
                {[
                    { id: 1, label: '1. Organization & Terms' },
                    { id: 2, label: '2. Paystack Direct Debit' },
                    { id: 3, label: '3. Financial Records (ML)' },
                ].map((item) => (
                    <Button
                        key={item.id}
                        type="button"
                        size="sm"
                        variant={step === item.id ? 'default' : 'outline'}
                        onClick={() => setStep(item.id)}
                    >
                        {item.label}
                    </Button>
                ))}
            </div>

            <form onSubmit={submit} className="max-w-2xl">
                {step === 1 && (
                    <Card>
                        <CardHeader>
                            <CardTitle>Organization Profile</CardTitle>
                            <CardDescription>Entity details, facility credit limit, and monthly repayment terms.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-1.5 sm:col-span-2">
                                    <Label htmlFor="name">Organization name</Label>
                                    <Input
                                        id="name"
                                        value={data.name}
                                        onChange={(e) => setField('name', e.target.value)}
                                        placeholder="e.g. Kora Logistics Ltd"
                                        autoFocus
                                    />
                                    <FieldError message={errors.name} />
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="registration_number">RC / Registration number</Label>
                                    <Input
                                        id="registration_number"
                                        value={data.registration_number}
                                        onChange={(e) => setField('registration_number', e.target.value)}
                                        placeholder="RC-1849201"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label>Industry</Label>
                                    <Select
                                        value={data.industry}
                                        onValueChange={(value) => setField('industry', value)}
                                    >
                                        <SelectTrigger className="w-full">
                                            <SelectValue placeholder="Select industry" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {INDUSTRIES.map((ind) => (
                                                <SelectItem key={ind} value={ind}>
                                                    {ind}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="contact_person">Primary contact</Label>
                                    <Input
                                        id="contact_person"
                                        value={data.contact_person}
                                        onChange={(e) => setField('contact_person', e.target.value)}
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="email">Treasury email (for Paystack)</Label>
                                    <Input
                                        id="email"
                                        type="email"
                                        value={data.email}
                                        onChange={(e) => setField('email', e.target.value)}
                                    />
                                    <FieldError message={errors.email} />
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="phone">Phone</Label>
                                    <Input
                                        id="phone"
                                        value={data.phone}
                                        onChange={(e) => setField('phone', e.target.value)}
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="credit_limit">Facility credit limit (NGN)</Label>
                                    <Input
                                        id="credit_limit"
                                        type="number"
                                        step="0.01"
                                        min="0.01"
                                        value={data.credit_limit}
                                        onChange={(e) => setField('credit_limit', e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="space-y-3 rounded-lg border p-4">
                                <p className="text-sm font-medium">Business address</p>
                                <Input
                                    placeholder="Street address"
                                    value={data.address_street}
                                    onChange={(e) => setField('address_street', e.target.value)}
                                />
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <Input
                                        placeholder="City"
                                        value={data.address_city}
                                        onChange={(e) => setField('address_city', e.target.value)}
                                    />
                                    <Input
                                        placeholder="State"
                                        value={data.address_state}
                                        onChange={(e) => setField('address_state', e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="space-y-3 rounded-lg border p-4">
                                <label className="flex items-center gap-2 text-sm font-medium">
                                    <Checkbox
                                        checked={data.auto_pay_enabled}
                                        onCheckedChange={(checked) => setField('auto_pay_enabled', checked === true)}
                                    />
                                    Enable automatic monthly Direct Debit repayment
                                </label>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="space-y-1">
                                        <Label htmlFor="auto_pay_day">Day of month (1–28)</Label>
                                        <Input
                                            id="auto_pay_day"
                                            type="number"
                                            min="1"
                                            max="28"
                                            disabled={!data.auto_pay_enabled}
                                            value={data.auto_pay_day}
                                            onChange={(e) => setField('auto_pay_day', e.target.value)}
                                        />
                                        <FieldError message={errors.auto_pay_day} />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="auto_pay_amount">Installment amount (optional)</Label>
                                        <Input
                                            id="auto_pay_amount"
                                            type="number"
                                            step="0.01"
                                            min="0.01"
                                            disabled={!data.auto_pay_enabled}
                                            placeholder="Full balance"
                                            value={data.auto_pay_amount}
                                            onChange={(e) => setField('auto_pay_amount', e.target.value)}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="flex justify-between">
                                <Button asChild variant="outline">
                                    <Link to="/customers">Cancel</Link>
                                </Button>
                                <Button type="button" disabled={!data.name.trim()} onClick={() => setStep(2)}>
                                    Next: Paystack Direct Debit
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {step === 2 && (
                    <Card>
                        <CardHeader>
                            <CardTitle>Paystack Direct Debit</CardTitle>
                            <CardDescription>Link the organization&apos;s bank account for automated repayments.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant={data.initialize_direct_debit && data.direct_debit_mode === 'hosted' ? 'default' : 'outline'}
                                    onClick={() => {
                                        setField('initialize_direct_debit', true)
                                        setField('direct_debit_mode', 'hosted')
                                    }}
                                >
                                    Paystack hosted link
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant={data.initialize_direct_debit && data.direct_debit_mode === 'account' ? 'default' : 'outline'}
                                    onClick={() => {
                                        setField('initialize_direct_debit', true)
                                        setField('direct_debit_mode', 'account')
                                    }}
                                >
                                    Pre-fill bank account
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant={!data.initialize_direct_debit ? 'default' : 'outline'}
                                    onClick={() => setField('initialize_direct_debit', false)}
                                >
                                    Link later
                                </Button>
                            </div>

                            {data.initialize_direct_debit && data.direct_debit_mode === 'account' && (
                                <div className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
                                    <div className="space-y-1.5">
                                        <Label>Bank</Label>
                                        {banks.length > 0 ? (
                                            <Select
                                                value={data.bank_code}
                                                onValueChange={(value) => setField('bank_code', value)}
                                            >
                                                <SelectTrigger className="w-full">
                                                    <SelectValue placeholder="Choose bank" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {banks.map((bank) => (
                                                        <SelectItem key={bank.code} value={String(bank.code)}>
                                                            {bank.name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        ) : (
                                            <Input
                                                placeholder={banksLoading ? 'Loading banks...' : 'Bank code (e.g. 058)'}
                                                value={data.bank_code}
                                                onChange={(e) => setField('bank_code', e.target.value)}
                                            />
                                        )}
                                        <FieldError message={errors.bank_code} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="account_number">Account number (NUBAN)</Label>
                                        <Input
                                            id="account_number"
                                            maxLength={10}
                                            placeholder="0123456789"
                                            value={data.account_number}
                                            onChange={(e) => setField('account_number', e.target.value)}
                                        />
                                        <FieldError message={errors.account_number} />
                                    </div>
                                </div>
                            )}

                            <div className="flex justify-between">
                                <Button type="button" variant="outline" onClick={() => setStep(1)}>
                                    Back
                                </Button>
                                <Button type="button" onClick={() => setStep(3)}>
                                    Next: Financial Records
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {step === 3 && (
                    <Card>
                        <CardHeader>
                            <CardTitle>Financial Records for ML Risk Assessment</CardTitle>
                            <CardDescription>Upload corporate bank statements or audited financials (optional).</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label>Document type</Label>
                                    <Select
                                        value={data.financial_document_type}
                                        onValueChange={(value) => setField('financial_document_type', value)}
                                    >
                                        <SelectTrigger className="w-full">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {DOCUMENT_TYPES.map((item) => (
                                                <SelectItem key={item.value} value={item.value}>
                                                    {item.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="financial_period_label">Period</Label>
                                    <Input
                                        id="financial_period_label"
                                        placeholder="e.g. Jun – Nov 2026"
                                        value={data.financial_period_label}
                                        onChange={(e) => setField('financial_period_label', e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed p-4">
                                <span className="text-xs text-muted-foreground">
                                    {data.financial_record
                                        ? `${data.financial_record.name} (${formatBytes(data.financial_record.size)})`
                                        : 'PDF, CSV, XLS, XLSX (max 15 MB)'}
                                </span>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".pdf,.csv,.txt,.xls,.xlsx"
                                    className="sr-only"
                                    onChange={(e) => setField('financial_record', e.target.files?.[0] ?? null)}
                                />
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => fileInputRef.current?.click()}
                                >
                                    <Upload className="size-3.5" />
                                    Choose file
                                </Button>
                            </div>
                            <FieldError message={errors.financial_record} />

                            <div className="flex justify-between">
                                <Button type="button" variant="outline" onClick={() => setStep(2)}>
                                    Back
                                </Button>
                                <Button type="submit" disabled={processing}>
                                    {processing ? 'Saving...' : 'Complete onboarding'}
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                )}
            </form>
        </AppLayout>
    )
}
