import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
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
import { ApiError } from '@/lib/api'

export const INDUSTRIES = [
    'Logistics & Supply Chain',
    'Agro-Processing',
    'Healthcare & Diagnostics',
    'Renewable Energy',
    'Construction & Engineering',
    'Manufacturing',
    'Wholesale & Distribution',
    'Technology & Telecoms',
    'Financial Services',
    'Other',
]

function FieldError({ message }) {
    if (!message) {
        return null
    }

    return <p className="text-xs text-destructive">{message}</p>
}

export default function CustomerForm({ customer = null, onSubmit, submitLabel = 'Save changes' }) {
    const [data, setData] = useState({
        name: customer?.name ?? '',
        registration_number: customer?.registration_number ?? '',
        industry: customer?.industry ?? '',
        contact_person: customer?.contact_person ?? '',
        phone: customer?.phone ?? '',
        email: customer?.email ?? '',
        credit_limit: customer?.credit_limit ?? '',
        address_street: customer?.address_street ?? '',
        address_city: customer?.address_city ?? '',
        address_state: customer?.address_state ?? '',
        auto_pay_enabled: Boolean(customer?.auto_pay_enabled),
        auto_pay_day: customer?.auto_pay_day ?? '',
        auto_pay_amount: customer?.auto_pay_amount ?? '',
    })
    const [errors, setErrors] = useState({})
    const [processing, setProcessing] = useState(false)

    const updateField = (key, value) => {
        setData((prev) => ({ ...prev, [key]: value }))
        setErrors((prev) => ({ ...prev, [key]: undefined }))
    }

    const handleSubmit = async (event) => {
        event.preventDefault()
        setProcessing(true)
        setErrors({})

        try {
            await onSubmit({
                ...data,
                credit_limit: data.credit_limit === '' ? null : Number(data.credit_limit),
                auto_pay_day: data.auto_pay_day === '' ? null : Number(data.auto_pay_day),
                auto_pay_amount: data.auto_pay_amount === '' ? null : Number(data.auto_pay_amount),
            })
        } catch (err) {
            if (err instanceof ApiError) {
                setErrors(err.fieldErrors())
            }
        } finally {
            setProcessing(false)
        }
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="name">Organization name</Label>
                    <Input
                        id="name"
                        value={data.name}
                        onChange={(e) => updateField('name', e.target.value)}
                        autoFocus
                    />
                    <FieldError message={errors.name} />
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="registration_number">RC / Registration number</Label>
                    <Input
                        id="registration_number"
                        value={data.registration_number}
                        onChange={(e) => updateField('registration_number', e.target.value)}
                    />
                    <FieldError message={errors.registration_number} />
                </div>

                <div className="space-y-1.5">
                    <Label>Industry</Label>
                    <Select
                        value={data.industry}
                        onValueChange={(value) => updateField('industry', value)}
                    >
                        <SelectTrigger className="w-full">
                            <SelectValue placeholder="Select industry" />
                        </SelectTrigger>
                        <SelectContent>
                            {INDUSTRIES.map((industry) => (
                                <SelectItem key={industry} value={industry}>
                                    {industry}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <FieldError message={errors.industry} />
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="contact_person">Primary contact</Label>
                    <Input
                        id="contact_person"
                        value={data.contact_person}
                        onChange={(e) => updateField('contact_person', e.target.value)}
                    />
                    <FieldError message={errors.contact_person} />
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="email">Treasury email</Label>
                    <Input
                        id="email"
                        type="email"
                        value={data.email}
                        onChange={(e) => updateField('email', e.target.value)}
                    />
                    <FieldError message={errors.email} />
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="phone">Phone</Label>
                    <Input
                        id="phone"
                        value={data.phone}
                        onChange={(e) => updateField('phone', e.target.value)}
                    />
                    <FieldError message={errors.phone} />
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="credit_limit">Credit limit (NGN)</Label>
                    <Input
                        id="credit_limit"
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={data.credit_limit}
                        onChange={(e) => updateField('credit_limit', e.target.value)}
                    />
                    <FieldError message={errors.credit_limit} />
                </div>
            </div>

            <div className="space-y-3 rounded-lg border p-4">
                <p className="text-sm font-medium">Business address</p>
                <div className="space-y-1.5">
                    <Label htmlFor="address_street">Street</Label>
                    <Input
                        id="address_street"
                        value={data.address_street}
                        onChange={(e) => updateField('address_street', e.target.value)}
                    />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                        <Label htmlFor="address_city">City</Label>
                        <Input
                            id="address_city"
                            value={data.address_city}
                            onChange={(e) => updateField('address_city', e.target.value)}
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="address_state">State</Label>
                        <Input
                            id="address_state"
                            value={data.address_state}
                            onChange={(e) => updateField('address_state', e.target.value)}
                        />
                    </div>
                </div>
            </div>

            <div className="space-y-3 rounded-lg border p-4">
                <label className="flex items-center gap-2 text-sm font-medium">
                    <Checkbox
                        id="auto_pay_enabled"
                        checked={data.auto_pay_enabled}
                        onCheckedChange={(checked) => updateField('auto_pay_enabled', checked === true)}
                    />
                    Enable automatic monthly repayment
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                        <Label htmlFor="auto_pay_day">Day of month (1–28)</Label>
                        <Input
                            id="auto_pay_day"
                            type="number"
                            min="1"
                            max="28"
                            disabled={!data.auto_pay_enabled}
                            value={data.auto_pay_day}
                            onChange={(e) => updateField('auto_pay_day', e.target.value)}
                        />
                        <FieldError message={errors.auto_pay_day} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="auto_pay_amount">Fixed installment (optional)</Label>
                        <Input
                            id="auto_pay_amount"
                            type="number"
                            step="0.01"
                            min="0.01"
                            disabled={!data.auto_pay_enabled}
                            placeholder="Full balance"
                            value={data.auto_pay_amount}
                            onChange={(e) => updateField('auto_pay_amount', e.target.value)}
                        />
                        <FieldError message={errors.auto_pay_amount} />
                    </div>
                </div>
            </div>

            <div className="flex gap-2">
                <Button type="submit" disabled={processing}>
                    {processing ? 'Saving...' : submitLabel}
                </Button>
                <Button asChild variant="outline">
                    <Link to={customer ? `/customers/${customer.id}` : '/customers'}>Cancel</Link>
                </Button>
            </div>
        </form>
    )
}
