import { useEffect } from 'react'
import { Landmark, ShieldCheck, TrendingUp } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

const highlights = [
    {
        icon: Landmark,
        title: 'Paystack Direct Debit Mandates',
        body: 'Authorize NGN corporate bank accounts and collect scheduled loan installments automatically.',
    },
    {
        icon: TrendingUp,
        title: 'Real-Time Facility Ledger',
        body: 'Track principal disbursements, repayments, credit limits, and portfolio recovery rates.',
    },
    {
        icon: ShieldCheck,
        title: 'ML Credit Risk Intake',
        body: 'Ingest audited financials, cashflow statements, and bank records per corporate borrower.',
    },
]

export default function AuthLayout({ title, description, children }) {
    useEffect(() => {
        document.title = title ? `${title} · Keel Ledger` : 'Keel Ledger'
    }, [title])

    return (
        <div className="grid min-h-screen bg-muted/30 lg:grid-cols-2 dark:bg-background">
            <div className="hidden flex-col justify-between border-r bg-zinc-950 p-10 text-zinc-100 lg:flex">
                <div className="flex items-center gap-3">
                    <span className="grid size-9 place-items-center rounded-xl bg-white text-sm font-bold text-zinc-950">
                        KL
                    </span>
                    <div>
                        <p className="text-base font-semibold tracking-tight">Keel Ledger</p>
                        <p className="text-xs text-zinc-400">Corporate Credit & Direct Debit OS</p>
                    </div>
                </div>

                <div className="max-w-md space-y-6">
                    <div className="space-y-2">
                        <span className="inline-block rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs text-zinc-300">
                            Laravel JSON API + React SPA
                        </span>
                        <h2 className="text-3xl font-semibold tracking-tight text-white">
                            Structured corporate lending with automated bank recovery.
                        </h2>
                    </div>

                    <div className="space-y-4">
                        {highlights.map(({ icon: Icon, title: itemTitle, body }) => (
                            <div key={itemTitle} className="flex items-start gap-3 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3.5">
                                <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-zinc-800 text-zinc-200">
                                    <Icon className="size-4" />
                                </span>
                                <div>
                                    <p className="text-sm font-medium text-zinc-100">{itemTitle}</p>
                                    <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">{body}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <p className="text-xs text-zinc-500">
                    Session-secured API · Paystack Direct Debit NGN · Private ML Statement Vault
                </p>
            </div>

            <div className="flex items-center justify-center p-4 sm:p-8">
                <Card className="w-full max-w-md shadow-sm">
                    <CardHeader className="space-y-1">
                        <div className="mb-2 flex items-center gap-2 lg:hidden">
                            <span className="grid size-7 place-items-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
                                KL
                            </span>
                            <span className="text-sm font-semibold">Keel Ledger</span>
                        </div>
                        <CardTitle className="text-xl">{title}</CardTitle>
                        {description && <CardDescription>{description}</CardDescription>}
                    </CardHeader>
                    <CardContent>{children}</CardContent>
                </Card>
            </div>
        </div>
    )
}
