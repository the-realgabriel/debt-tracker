export default function CustomerAvatar({ name = '', size = 'md' }) {
    const initials =
        name
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0])
            .join('')
            .toUpperCase() || 'OR'

    const sizeClass = {
        sm: 'size-7 text-[11px]',
        md: 'size-8 text-xs',
        lg: 'size-10 text-sm',
    }[size] ?? 'size-8 text-xs'

    return (
        <span
            aria-hidden="true"
            className={`inline-grid shrink-0 place-items-center rounded-full bg-muted font-medium text-foreground ${sizeClass}`}
        >
            {initials}
        </span>
    )
}
