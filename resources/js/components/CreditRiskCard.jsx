import { useRef, useState } from 'react'
import { FileText, Trash, Upload } from 'lucide-react'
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
import { useToast } from '@/context/ToastContext'
import { ApiError, api } from '@/lib/api'
import { formatBytes, shortDate } from '@/lib/format'

const DOCUMENT_TYPES = [
    { value: 'bank_statement', label: 'Bank statement' },
    { value: 'audited_financials', label: 'Audited financials' },
    { value: 'cashflow_statement', label: 'Cashflow statement' },
    { value: 'tax_clearance', label: 'Tax & filing record' },
    { value: 'other', label: 'Other financial record' },
]

export default function CreditRiskCard({ customer, financialRecords = [], onMutated }) {
    const fileInputRef = useRef(null)
    const toast = useToast()

    const [documentType, setDocumentType] = useState('bank_statement')
    const [periodLabel, setPeriodLabel] = useState('')
    const [file, setFile] = useState(null)
    const [fileError, setFileError] = useState(null)
    const [uploading, setUploading] = useState(false)
    const [deletingId, setDeletingId] = useState(null)

    const submitRecord = async (event) => {
        event.preventDefault()

        if (!file || uploading) {
            return
        }

        setUploading(true)
        setFileError(null)

        const formData = new FormData()
        formData.append('document_type', documentType)
        formData.append('period_label', periodLabel)
        formData.append('file', file)

        try {
            const res = await api.post(`/api/v1/customers/${customer.id}/financial-records`, formData)
            toast.success(res.message || 'Financial record uploaded.')
            setFile(null)
            setPeriodLabel('')
            if (fileInputRef.current) {
                fileInputRef.current.value = ''
            }
            if (onMutated) {
                await onMutated()
            }
        } catch (err) {
            if (err instanceof ApiError) {
                const fieldErrs = err.fieldErrors()
                setFileError(fieldErrs.file || err.message)
            } else {
                setFileError('Upload failed.')
            }
        } finally {
            setUploading(false)
        }
    }

    const removeRecord = async (recordId) => {
        if (!window.confirm('Remove this financial record?')) {
            return
        }

        setDeletingId(recordId)
        try {
            const res = await api.delete(`/api/v1/customers/${customer.id}/financial-records/${recordId}`)
            toast.success(res.message || 'Financial record removed.')
            if (onMutated) {
                await onMutated()
            }
        } catch (err) {
            toast.error(err.message || 'Could not remove record.')
        } finally {
            setDeletingId(null)
        }
    }

    return (
        <Card>
            <CardHeader className="flex flex-row items-start justify-between space-y-0">
                <div>
                    <CardTitle>ML Credit Risk Assessment</CardTitle>
                    <CardDescription>
                        Upload {customer.name}&apos;s bank statements and financial records for ML scoring.
                    </CardDescription>
                </div>
                <Badge variant="secondary">{customer.risk_tier || 'Model pending'}</Badge>
            </CardHeader>

            <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-lg border bg-muted/30 p-3">
                        <p className="text-xs text-muted-foreground">Risk score</p>
                        <p className="mt-1 text-lg font-semibold tabular-nums">
                            {customer.risk_score !== null && customer.risk_score !== undefined
                                ? `${customer.risk_score}/100`
                                : '—'}
                        </p>
                    </div>
                    <div className="rounded-lg border bg-muted/30 p-3">
                        <p className="text-xs text-muted-foreground">Utilization</p>
                        <p className="mt-1 text-lg font-semibold tabular-nums">
                            {customer.utilization_pct !== null && customer.utilization_pct !== undefined
                                ? `${customer.utilization_pct}%`
                                : '—'}
                        </p>
                    </div>
                    <div className="rounded-lg border bg-muted/30 p-3">
                        <p className="text-xs text-muted-foreground">Records</p>
                        <p className="mt-1 text-lg font-semibold tabular-nums">{financialRecords.length}</p>
                    </div>
                </div>

                <form onSubmit={submitRecord} className="space-y-3 rounded-lg border p-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label>Document type</Label>
                            <Select value={documentType} onValueChange={setDocumentType}>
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
                            <Label htmlFor="period_label">Period</Label>
                            <Input
                                id="period_label"
                                placeholder="e.g. Jun – Nov 2026"
                                value={periodLabel}
                                onChange={(e) => setPeriodLabel(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed px-3 py-2.5">
                        <span className="truncate text-xs text-muted-foreground">
                            {file
                                ? `${file.name} (${formatBytes(file.size)})`
                                : 'PDF, CSV, XLS, XLSX (max 15 MB)'}
                        </span>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".pdf,.csv,.txt,.xls,.xlsx"
                            className="sr-only"
                            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                        />
                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => fileInputRef.current?.click()}
                            >
                                <Upload className="size-3.5" />
                                Choose file
                            </Button>
                            <Button type="submit" size="sm" disabled={!file || uploading}>
                                {uploading ? 'Uploading...' : 'Upload'}
                            </Button>
                        </div>
                    </div>

                    {fileError && <p className="text-xs text-destructive">{fileError}</p>}
                </form>

                {financialRecords.length > 0 && (
                    <div className="space-y-2">
                        {financialRecords.map((record) => (
                            <div
                                key={record.id}
                                className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                            >
                                <div className="flex min-w-0 items-center gap-2">
                                    <FileText className="size-4 shrink-0 text-muted-foreground" />
                                    <div className="min-w-0">
                                        <p className="truncate font-medium">{record.original_name}</p>
                                        <p className="truncate text-muted-foreground">
                                            {record.document_type_label}
                                            {record.period_label ? ` · ${record.period_label}` : ''} ·{' '}
                                            {formatBytes(record.size_bytes)} · {shortDate(record.created_at)}
                                        </p>
                                    </div>
                                </div>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    disabled={deletingId === record.id}
                                    onClick={() => removeRecord(record.id)}
                                    aria-label="Delete record"
                                >
                                    <Trash className="size-3.5" />
                                </Button>
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
