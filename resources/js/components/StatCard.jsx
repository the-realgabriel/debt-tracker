import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function StatCard({ label, value, hint = null, badge = null, progress = null }) {
    return (
        <Card className="gap-3 py-4">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-0">
                <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    {label}
                </CardTitle>
                {badge && <span className="text-xs font-medium text-muted-foreground">{badge}</span>}
            </CardHeader>
            <CardContent className="space-y-2">
                <div className="text-2xl font-semibold tracking-tight tabular-nums">{value}</div>
                {typeof progress === 'number' && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                            className="h-full rounded-full bg-primary transition-all"
                            style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
                        />
                    </div>
                )}
                {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
            </CardContent>
        </Card>
    )
}
