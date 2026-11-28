import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Trash, Upload } from 'lucide-react'
import AppLayout from '@/layouts/AppLayout'
import EmptyState from '@/components/EmptyState'
import LoadingState from '@/components/LoadingState'
import StatCard from '@/components/StatCard'
import { MandateStatusBadge } from '@/components/StatusBadge'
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
import { ApiError, api } from '@/lib/api'
import { formatBytes, money, shortDate } from '@/lib/format'

const DOCUMENT_TYPES = [
    { value: 'bank_statement', label: 'Bank statement' },
    { value: 'audited_financials', label: 'Audited financials' },
    { value: 'cashflow_statement', label: 'Cashflow statement' },
    { value: 'tax_clearance', label: 'Tax & filing record' },
    { value: 'other', label: 'Other financial record' },
]

export default function RiskIndex() {
    const fileInputRef = useRef(null)
    const { refreshSession } = useAuth()
    const toast = useToast()

    const [organizations, setOrganizations] = useState([])
    const [recentRecords, setRecentRecords] = useState([])
    const [summary, setSummary] = useState({})
    const [loading, setLoading] = useState(true)

    const [selectedOrgId, setSelectedOrgId] = useState('')
    const [documentType, setDocumentType] = useState('bank_statement')
    const [periodLabel, setPeriodLabel] = useState('')
    const [file, setFile] = useState(null)
    const [fileError, setFileError] = useState(null)
    const [uploading, setUploading] = useState(false)

    const loadRisk = useCallback(async () => {
        try {
            const res = await api.get('/api/v1/risk')
            const orgs = res.organizations ?? []
            setOrganizations(orgs)
            setRecentRecords(res.recent_records ?? [])
            setSummary(res.summary ?? {})
            setSelectedOrgId((current) => current || (orgs[0] ? String(orgs[0].id) : ''))
        } catch (err) {
            toast.error(err.message || 'Failed to load risk hub.')
        } finally {
            setLoading(false)
        }
    }, [toast])

    useEffect(() => {
        loadRisk()
    }, [loadRisk])

    const submitUpload = async (event) => {
        event.preventDefault()

        if (!selectedOrgId || !file || uploading) {
            return
        }

        setUploading(true)
        setFileError(null)

        const formData = new FormData()
        formData.append('document_type', documentType)
        formData.append('period_label', periodLabel)
        formData.append('file', file)

        try {
            const res = await api.post(`/api/v1/customers/${selectedOrgId}/financial-records`, formData)
            toast.success(res.message || 'Financial record uploaded.')
            setFile(null)
            setPeriodLabel('')
            if (fileInputRef.current) {
                fileInputRef.current.value = ''
            }
            await Promise.all([loadRisk(), refreshSession()])
        } catch (err) {
            if (err instanceof ApiError) {
                setFileError(err.fieldErrors().file || err.message)
            } else {
                setFileError('Upload failed.')
            }
        } finally {
            setUploading(false)
        }
    }

    const deleteRecord = async (record) => {
        if (!window.confirm('Remove this financial record?')) {
            return
        }

        try {
            const res = await api.delete(`/api/v1/customers/${record.customer_id}/financial-records/${record.id}`)
            toast.success(res.message || 'Record removed.')
            await Promise.all([loadRisk(), refreshSession()])
        } catch (err) {
            toast.error(err.message || 'Could not remove record.')
        }
    }

    return (
        <AppLayout
            title="ML Credit Risk Hub"
            description="Upload corporate bank statements and financial records for credit risk scoring."
            onPortfolioMutated={loadRisk}
        >
            {loading ? (
                <LoadingState label="Loading ML risk intake..." />
            ) : (
                <>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                        <StatCard
                            label="Financials Coverage"
                            value={`${summary.coverage_pct ?? 0}%`}
                            progress={summary.coverage_pct ?? 0}
                        />
                        <StatCard label="Uploaded Records" value={String(summary.total_records ?? 0)} />
                        <StatCard label="Direct Debit Linked" value={String(summary.with_active_mandate ?? 0)} />
                        <StatCard
                            label="ML Scored Orgs"
                            value={String(summary.scored_organizations ?? 0)}
                            hint="Scoring model intake"
                        />
                    </div>

                    <div className="grid gap-4 lg:grid-cols-7">
                        <Card className="lg:col-span-3">
                            <CardHeader>
                                <CardTitle>Upload Financial Statement</CardTitle>
                                <CardDescription>
                                    Attach bank statements or audited financials to an organization.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                {organizations.length === 0 ? (
                                    <EmptyState
                                        title="No organizations yet"
                                        description="Onboard an organization before uploading financial records."
                                        action={
                                            <Button asChild size="sm">
                                                <Link to="/customers/create">Onboard organization</Link>
                                            </Button>
                                        }
                                    />
                                ) : (
                                    <form onSubmit={submitUpload} className="space-y-3">
                                        <div className="space-y-1.5">
                                            <Label>Organization</Label>
                                            <Select value={selectedOrgId} onValueChange={setSelectedOrgId}>
                                                <SelectTrigger className="w-full">
                                                    <SelectValue placeholder="Choose organization" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {organizations.map((org) => (
                                                        <SelectItem key={org.id} value={String(org.id)}>
                                                            {org.name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>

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
                                            <Label htmlFor="risk_period_label">Period</Label>
                                            <Input
                                                id="risk_period_label"
                                                placeholder="e.g. Jun – Nov 2026"
                                                value={periodLabel}
                                                onChange={(e) => setPeriodLabel(e.target.value)}
                                            />
                                        </div>

                                        <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed p-3">
                                            <span className="truncate text-xs text-muted-foreground">
                                                {file
                                                    ? `${file.name} (${formatBytes(file.size)})`
                                                    : 'PDF, CSV, XLS, XLSX'}
                                            </span>
                                            <input
                                                ref={fileInputRef}
                                                type="file"
                                                accept=".pdf,.csv,.txt,.xls,.xlsx"
                                                className="sr-only"
                                                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                                            />
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => fileInputRef.current?.click()}
                                            >
                                                <Upload className="size-3.5" />
                                                Browse
                                            </Button>
                                        </div>

                                        {fileError && <p className="text-xs text-destructive">{fileError}</p>}

                                        <Button
                                            type="submit"
                                            className="w-full"
                                            disabled={!file || !selectedOrgId || uploading}
                                        >
                                            {uploading ? 'Uploading...' : 'Upload record'}
                                        </Button>
                                    </form>
                                )}
                            </CardContent>
                        </Card>

                        <Card className="lg:col-span-4">
                            <CardHeader>
                                <CardTitle>Organization Readiness</CardTitle>
                                <CardDescription>
                                    Uploaded statements, Direct Debit status, and ML scores.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Organization</TableHead>
                                            <TableHead>Records</TableHead>
                                            <TableHead>Mandate</TableHead>
                                            <TableHead className="text-right">Balance</TableHead>
                                            <TableHead className="text-right">Score</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {organizations.map((org) => (
                                            <TableRow key={org.id}>
                                                <TableCell>
                                                    <Link
                                                        to={`/customers/${org.id}`}
                                                        className="font-medium hover:underline"
                                                    >
                                                        {org.name}
                                                    </Link>
                                                </TableCell>
                                                <TableCell>{org.financial_records_count ?? 0}</TableCell>
                                                <TableCell>
                                                    {org.direct_debit_mandate ? (
                                                        <MandateStatusBadge
                                                            status={org.direct_debit_mandate.status}
                                                        />
                                                    ) : (
                                                        <Badge variant="outline">None</Badge>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {money(org.balance)}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    {org.risk_score ?? '—'}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </div>

                    {recentRecords.length > 0 && (
                        <Card>
                            <CardHeader>
                                <CardTitle>Recent Uploaded Records</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>File</TableHead>
                                            <TableHead>Organization</TableHead>
                                            <TableHead>Type</TableHead>
                                            <TableHead>Period</TableHead>
                                            <TableHead className="text-right">Uploaded</TableHead>
                                            <TableHead className="text-right">Action</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {recentRecords.map((record) => (
                                            <TableRow key={record.id}>
                                                <TableCell className="font-medium">{record.original_name}</TableCell>
                                                <TableCell>
                                                    <Link
                                                        to={`/customers/${record.customer_id}`}
                                                        className="hover:underline"
                                                    >
                                                        {record.customer_name}
                                                    </Link>
                                                </TableCell>
                                                <TableCell className="text-muted-foreground">
                                                    {record.document_type_label}
                                                </TableCell>
                                                <TableCell className="text-muted-foreground">
                                                    {record.period_label || '—'}
                                                </TableCell>
                                                <TableCell className="text-right text-muted-foreground">
                                                    {shortDate(record.created_at)}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon-sm"
                                                        onClick={() => deleteRecord(record)}
                                                        aria-label="Delete record"
                                                    >
                                                        <Trash className="size-3.5" />
                                                    </Button>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    )}
                </>
            )}
        </AppLayout>
    )
}
