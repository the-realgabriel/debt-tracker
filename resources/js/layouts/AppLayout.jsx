import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import {
    ArrowLeft,
    Bell,
    Building,
    CheckCircle2,
    LayoutDashboard,
    Loader2,
    LogOut,
    Moon,
    Plus,
    ReceiptText,
    ShieldCheck,
    Sun,
    Zap,
} from 'lucide-react'
import CustomerAvatar from '@/components/CustomerAvatar'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { useAuth } from '@/context/AuthContext'
import { DirectDebitRedirectBanner, useToast } from '@/context/ToastContext'
import { api } from '@/lib/api'

const navigation = [
    { href: '/dashboard', label: 'Overview', icon: LayoutDashboard, match: (p) => p === '/' || p === '/dashboard' },
    { href: '/customers', label: 'Organizations', icon: Building, match: (p) => p.startsWith('/customers') },
    { href: '/transactions', label: 'Loan Ledger', icon: ReceiptText, match: (p) => p.startsWith('/transactions') },
    { href: '/risk', label: 'Risk & ML', icon: ShieldCheck, match: (p) => p.startsWith('/risk') },
]

export default function AppLayout({
    title,
    description = null,
    actions = null,
    backHref = null,
    backLabel = null,
    onPortfolioMutated = null,
    children,
}) {
    const location = useLocation()
    const navigate = useNavigate()
    const { user, paystackConfigured, navContext, theme, toggleTheme, logout, refreshSession } = useAuth()
    const toast = useToast()

    const [runningAutoPay, setRunningAutoPay] = useState(false)
    const [alertsOpen, setAlertsOpen] = useState(false)
    const alertsRef = useRef(null)

    useEffect(() => {
        document.title = title ? `${title} · Keel Ledger` : 'Keel Ledger'
    }, [title])

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (alertsRef.current && !alertsRef.current.contains(event.target)) {
                setAlertsOpen(false)
            }
        }

        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])

    const handleRunAutoPay = async () => {
        if (runningAutoPay) {
            return
        }

        setRunningAutoPay(true)
        try {
            const result = await api.post('/api/v1/auto-pay/run', {})
            toast.success(result.message, 'Auto-Debit Collection')
            await refreshSession()
            if (onPortfolioMutated) {
                onPortfolioMutated()
            }
            window.dispatchEvent(new CustomEvent('portfolio:mutated'))
        } catch (err) {
            toast.error(err.message || 'Could not run automatic repayments.')
        } finally {
            setRunningAutoPay(false)
            setAlertsOpen(false)
        }
    }

    const handleLogout = async () => {
        await logout()
        navigate('/login', { replace: true })
    }

    const alerts = navContext?.alerts ?? []
    const unreadCount = Number(navContext?.unread_alerts_count ?? 0)
    const orgAvatars = navContext?.organization_avatars ?? []

    return (
        <div className="flex min-h-screen bg-muted/20 text-foreground dark:bg-background">
            {/* Desktop Sidebar */}
            <aside className="hidden w-64 shrink-0 flex-col border-r bg-sidebar px-3.5 py-5 lg:flex">
                <div className="flex items-center justify-between px-2 pb-4">
                    <Link to="/dashboard" className="flex items-center gap-2.5">
                        <span className="grid size-8 place-items-center rounded-lg bg-primary text-xs font-bold text-primary-foreground shadow-xs">
                            KL
                        </span>
                        <div>
                            <p className="text-sm font-semibold tracking-tight">Keel Ledger</p>
                            <p className="text-[11px] text-muted-foreground">Corporate Credit Ops</p>
                        </div>
                    </Link>
                </div>

                <div className="mx-2 mb-4 flex items-center gap-2 rounded-lg border bg-background/70 px-2.5 py-1.5 text-xs">
                    <span
                        className={`size-2 rounded-full ${
                            paystackConfigured ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                    />
                    <span className="truncate font-medium">
                        {paystackConfigured ? 'Paystack Live Feed' : 'Paystack Demo Mode'}
                    </span>
                </div>

                <nav className="flex flex-col gap-1">
                    {navigation.map(({ href, label, icon: Icon, match }) => {
                        const active = match(location.pathname)

                        return (
                            <Link
                                key={href}
                                to={href}
                                aria-current={active ? 'page' : undefined}
                                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                                    active
                                        ? 'bg-primary text-primary-foreground shadow-xs'
                                        : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                                }`}
                            >
                                <Icon className="size-4" />
                                {label}
                            </Link>
                        )
                    })}
                </nav>

                {orgAvatars.length > 0 && (
                    <div className="mt-6 px-2">
                        <p className="mb-2 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                            Active Borrowers
                        </p>
                        <div className="flex flex-col gap-1">
                            {orgAvatars.map((org) => (
                                <Link
                                    key={org.id}
                                    to={`/customers/${org.id}`}
                                    className="flex items-center gap-2 rounded-md px-1.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                                >
                                    <CustomerAvatar name={org.name} size="sm" />
                                    <span className="truncate font-medium">{org.name}</span>
                                </Link>
                            ))}
                        </div>
                    </div>
                )}

                <div className="mt-auto flex flex-col gap-3 pt-4">
                    <Button
                        variant="outline"
                        size="sm"
                        className="w-full justify-start"
                        disabled={runningAutoPay}
                        onClick={handleRunAutoPay}
                    >
                        {runningAutoPay ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4" />}
                        {runningAutoPay ? 'Running debits...' : 'Run due auto-debits'}
                    </Button>

                    <Separator />

                    {user && (
                        <div className="flex items-center justify-between gap-2 px-1">
                            <div className="flex min-w-0 items-center gap-2">
                                <CustomerAvatar name={user.name} size="sm" />
                                <div className="min-w-0">
                                    <p className="truncate text-xs font-medium">{user.name}</p>
                                    <p className="truncate text-[11px] text-muted-foreground">{user.email}</p>
                                </div>
                            </div>
                            <Button variant="ghost" size="icon-sm" onClick={handleLogout} aria-label="Sign out">
                                <LogOut className="size-4" />
                            </Button>
                        </div>
                    )}
                </div>
            </aside>

            {/* Main Workspace */}
            <div className="flex min-w-0 flex-1 flex-col">
                <header className="sticky top-0 z-30 border-b bg-background/85 px-4 py-3.5 backdrop-blur lg:px-8">
                    <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                            {backHref && (
                                <Link
                                    to={backHref}
                                    className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                                >
                                    <ArrowLeft className="size-3.5" />
                                    {backLabel || 'Back'}
                                </Link>
                            )}
                            <h1 className="truncate text-lg font-semibold tracking-tight lg:text-xl">{title}</h1>
                            {description && (
                                <p className="text-xs text-muted-foreground">{description}</p>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {actions}

                            {/* Alerts Popover */}
                            <div className="relative" ref={alertsRef}>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon-sm"
                                    onClick={() => setAlertsOpen((open) => !open)}
                                    aria-label="Portfolio alerts"
                                    className="relative"
                                >
                                    <Bell className="size-4" />
                                    {unreadCount > 0 && (
                                        <span className="absolute -top-1 -right-1 grid size-4 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                                            {unreadCount}
                                        </span>
                                    )}
                                </Button>

                                {alertsOpen && (
                                    <div className="absolute right-0 mt-2 w-80 rounded-xl border bg-popover p-3 text-popover-foreground shadow-xl">
                                        <div className="mb-2 flex items-center justify-between px-1">
                                            <p className="text-xs font-semibold">Portfolio Signals</p>
                                            <span className="text-[11px] text-muted-foreground">
                                                {alerts.length} active
                                            </span>
                                        </div>
                                        <div className="flex flex-col gap-2">
                                            {alerts.length === 0 ? (
                                                <div className="flex items-center gap-2 rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                                                    <CheckCircle2 className="size-4 text-emerald-500" />
                                                    All portfolio checks clear.
                                                </div>
                                            ) : (
                                                alerts.map((alert) => (
                                                    <div
                                                        key={alert.id}
                                                        className="rounded-lg border bg-background/60 p-2.5 text-xs"
                                                    >
                                                        <div className="flex items-start justify-between gap-2">
                                                            <p className="font-medium">{alert.title}</p>
                                                            <span className="shrink-0 text-[10px] text-muted-foreground">
                                                                {alert.time}
                                                            </span>
                                                        </div>
                                                        <p className="mt-0.5 text-muted-foreground">{alert.subtitle}</p>
                                                        {alert.actionable ? (
                                                            <div className="mt-2 flex items-center gap-1.5">
                                                                <Button
                                                                    size="sm"
                                                                    className="h-7 px-2.5 text-xs"
                                                                    disabled={runningAutoPay}
                                                                    onClick={handleRunAutoPay}
                                                                >
                                                                    {alert.accept_label || 'Collect now'}
                                                                </Button>
                                                                <Button
                                                                    size="sm"
                                                                    variant="ghost"
                                                                    className="h-7 px-2 text-xs"
                                                                    onClick={() => setAlertsOpen(false)}
                                                                >
                                                                    {alert.decline_label || 'Later'}
                                                                </Button>
                                                            </div>
                                                        ) : (
                                                            alert.href && (
                                                                <Link
                                                                    to={alert.href}
                                                                    onClick={() => setAlertsOpen(false)}
                                                                    className="mt-1.5 inline-block font-medium text-primary underline underline-offset-4"
                                                                >
                                                                    Inspect
                                                                </Link>
                                                            )
                                                        )}
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>

                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={toggleTheme}
                                aria-label="Toggle color theme"
                            >
                                {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
                            </Button>

                            {user && (
                                <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    className="lg:hidden"
                                    onClick={handleLogout}
                                    aria-label="Sign out"
                                >
                                    <LogOut className="size-4" />
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* Mobile Navigation */}
                    <nav className="mt-3 flex items-center gap-1 overflow-x-auto lg:hidden">
                        {navigation.map(({ href, label, match }) => {
                            const active = match(location.pathname)

                            return (
                                <Link
                                    key={href}
                                    to={href}
                                    className={`shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium ${
                                        active
                                            ? 'bg-primary text-primary-foreground'
                                            : 'text-muted-foreground hover:bg-accent'
                                    }`}
                                >
                                    {label}
                                </Link>
                            )
                        })}
                        <Link
                            to="/customers/create"
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium"
                        >
                            <Plus className="size-3" />
                            Onboard
                        </Link>
                    </nav>
                </header>

                <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 lg:p-8">
                    <DirectDebitRedirectBanner />
                    {children}
                </main>
            </div>
        </div>
    )
}
