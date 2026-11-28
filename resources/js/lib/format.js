const moneyFormatter = new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})

export function money(value) {
    return moneyFormatter.format(Number(value ?? 0))
}

export function moneyParts(value) {
    const amount = Number(value ?? 0)
    const formatted = moneyFormatter.format(amount)
    const dotIndex = formatted.lastIndexOf('.')

    if (dotIndex === -1) {
        return { whole: formatted, fraction: '.00' }
    }

    return {
        whole: formatted.slice(0, dotIndex),
        fraction: formatted.slice(dotIndex),
    }
}

export function compactMoney(value) {
    const amount = Number(value ?? 0)
    const abs = Math.abs(amount)
    const sign = amount < 0 ? '−' : ''

    if (abs >= 1_000_000_000) {
        return `${sign}₦${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`
    }

    if (abs >= 1_000_000) {
        return `${sign}₦${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
    }

    if (abs >= 1_000) {
        return `${sign}₦${(abs / 1_000).toFixed(0)}k`
    }

    return `${sign}₦${abs.toFixed(0)}`
}

export function shortDate(value) {
    if (!value) {
        return '—'
    }

    const normalized = value.includes('T') ? value : `${value}T00:00:00`

    return new Date(normalized).toLocaleDateString('en-NG', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    })
}

export function formatBytes(bytes) {
    const size = Number(bytes ?? 0)

    if (size < 1024) {
        return `${size} B`
    }

    if (size < 1024 * 1024) {
        return `${(size / 1024).toFixed(1)} KB`
    }

    return `${(size / (1024 * 1024)).toFixed(1)} MB`
}
