import { Loader2 } from 'lucide-react'

export default function LoadingState({ label = 'Loading portfolio data...' }) {
    return (
        <div className="flex min-h-64 flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-card/50 p-8 text-xs text-muted-foreground">
            <Loader2 className="size-5 animate-spin text-foreground" />
            <span>{label}</span>
        </div>
    )
}
