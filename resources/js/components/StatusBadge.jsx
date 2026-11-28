import { Badge } from '@/components/ui/badge'

const mandateVariants = {
    active: { label: 'Active', variant: 'default' },
    created: { label: 'Created', variant: 'secondary' },
    pending: { label: 'Pending', variant: 'outline' },
    revoked: { label: 'Revoked', variant: 'secondary' },
    failed: { label: 'Failed', variant: 'destructive' },
}

const chargeVariants = {
    success: { label: 'Settled', variant: 'default' },
    pending: { label: 'Pending', variant: 'outline' },
    failed: { label: 'Failed', variant: 'destructive' },
    reversed: { label: 'Reversed', variant: 'secondary' },
}

export function MandateStatusBadge({ status }) {
    const item = mandateVariants[status] ?? { label: status ?? 'Unknown', variant: 'outline' }

    return <Badge variant={item.variant}>{item.label}</Badge>
}

export function ChargeStatusBadge({ status }) {
    const item = chargeVariants[status] ?? { label: status ?? 'Unknown', variant: 'outline' }

    return <Badge variant={item.variant}>{item.label}</Badge>
}
