export default function EmptyState({ title, description, action }) {
    return (
        <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-8 text-center">
            <p className="text-sm font-medium">{title}</p>
            {description && <p className="max-w-sm text-xs text-muted-foreground">{description}</p>}
            {action && <div className="pt-2">{action}</div>}
        </div>
    )
}
