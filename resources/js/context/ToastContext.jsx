import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { AlertCircle, ArrowUpRight, CheckCircle2, Info, X } from 'lucide-react'

const ToastContext = createContext(null)

let nextId = 1

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([])
    const [redirectBannerUrl, setRedirectBannerUrl] = useState(null)

    const dismiss = useCallback((id) => {
        setToasts((prev) => prev.filter((item) => item.id !== id))
    }, [])

    const push = useCallback((type, message, title = null) => {
        if (!message) {
            return
        }

        const id = nextId++
        setToasts((prev) => [...prev.slice(-3), { id, type, title, message }])

        window.setTimeout(() => {
            setToasts((prev) => prev.filter((item) => item.id !== id))
        }, 5000)
    }, [])

    const value = useMemo(
        () => ({
            success: (message, title = 'Success') => push('success', message, title),
            error: (message, title = 'Error') => push('error', message, title),
            info: (message, title = 'Notice') => push('info', message, title),
            redirectBannerUrl,
            setRedirectBannerUrl,
            clearRedirectBanner: () => setRedirectBannerUrl(null),
        }),
        [push, redirectBannerUrl],
    )

    return (
        <ToastContext.Provider value={value}>
            {children}

            {toasts.length > 0 && (
                <div
                    aria-live="polite"
                    className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2"
                >
                    {toasts.map((toast) => {
                        const Icon =
                            toast.type === 'error'
                                ? AlertCircle
                                : toast.type === 'success'
                                    ? CheckCircle2
                                    : Info

                        const toneClasses =
                            toast.type === 'error'
                                ? 'border-destructive/40 bg-card text-foreground'
                                : 'border-border bg-card text-foreground'

                        const iconClasses =
                            toast.type === 'error'
                                ? 'text-destructive'
                                : toast.type === 'success'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-sky-600 dark:text-sky-400'

                        return (
                            <div
                                key={toast.id}
                                className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg backdrop-blur ${toneClasses}`}
                            >
                                <Icon className={`mt-0.5 size-4 shrink-0 ${iconClasses}`} />
                                <div className="min-w-0 flex-1 text-xs">
                                    {toast.title && <p className="font-semibold">{toast.title}</p>}
                                    <p className="mt-0.5 text-muted-foreground">{toast.message}</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => dismiss(toast.id)}
                                    className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                                    aria-label="Dismiss notification"
                                >
                                    <X className="size-3.5" />
                                </button>
                            </div>
                        )
                    })}
                </div>
            )}
        </ToastContext.Provider>
    )
}

export function DirectDebitRedirectBanner() {
    const { redirectBannerUrl, clearRedirectBanner } = useToast()

    if (!redirectBannerUrl) {
        return null
    }

    return (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-emerald-950 dark:text-emerald-100">
                    Paystack Direct Debit authorization link is ready:
                </span>
                <a
                    href={redirectBannerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-emerald-700 underline underline-offset-4 dark:text-emerald-300"
                >
                    Open Paystack checkout
                    <ArrowUpRight className="size-3.5" />
                </a>
            </div>
            <button
                type="button"
                onClick={clearRedirectBanner}
                className="rounded-md p-1 text-muted-foreground hover:bg-background/60 hover:text-foreground"
                aria-label="Dismiss banner"
            >
                <X className="size-4" />
            </button>
        </div>
    )
}

export function useToast() {
    const ctx = useContext(ToastContext)
    if (!ctx) {
        throw new Error('useToast must be used within ToastProvider')
    }

    return ctx
}
