import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Outlet, Route, Routes, Link } from 'react-router'
import { Loader2 } from 'lucide-react'
import { AuthProvider, useAuth } from '@/context/AuthContext'
import { ToastProvider } from '@/context/ToastContext'
import { Button } from '@/components/ui/button'
import Login from '@/pages/Auth/Login'
import Register from '@/pages/Auth/Register'
import Dashboard from '@/pages/Dashboard'
import CustomersIndex from '@/pages/Customers/Index'
import CustomersCreate from '@/pages/Customers/Create'
import CustomersShow from '@/pages/Customers/Show'
import CustomersEdit from '@/pages/Customers/Edit'
import TransactionsIndex from '@/pages/Transactions/Index'
import TransactionsCreate from '@/pages/Transactions/Create'
import RiskIndex from '@/pages/Risk/Index'

function BootScreen() {
    return (
        <div className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">
            <div className="flex items-center gap-2 text-sm">
                <Loader2 className="size-4 animate-spin text-foreground" />
                <span>Initializing Keel Ledger...</span>
            </div>
        </div>
    )
}

function ProtectedRoute() {
    const { user, loading } = useAuth()

    if (loading) {
        return <BootScreen />
    }

    if (!user) {
        return <Navigate to="/login" replace />
    }

    return <Outlet />
}

function GuestRoute() {
    const { user, loading } = useAuth()

    if (loading) {
        return <BootScreen />
    }

    if (user) {
        return <Navigate to="/dashboard" replace />
    }

    return <Outlet />
}

function NotFound() {
    return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background p-6 text-center">
            <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">404</p>
            <h1 className="text-xl font-semibold">Page not found</h1>
            <p className="max-w-sm text-xs text-muted-foreground">
                The page you requested does not exist in Keel Ledger.
            </p>
            <Button asChild size="sm">
                <Link to="/dashboard">Back to dashboard</Link>
            </Button>
        </div>
    )
}

function App() {
    return (
        <ToastProvider>
            <AuthProvider>
                <BrowserRouter>
                    <Routes>
                        <Route path="/" element={<Navigate to="/dashboard" replace />} />

                        <Route element={<GuestRoute />}>
                            <Route path="/login" element={<Login />} />
                            <Route path="/register" element={<Register />} />
                        </Route>

                        <Route element={<ProtectedRoute />}>
                            <Route path="/dashboard" element={<Dashboard />} />
                            <Route path="/customers" element={<CustomersIndex />} />
                            <Route path="/customers/create" element={<CustomersCreate />} />
                            <Route path="/customers/:customerId" element={<CustomersShow />} />
                            <Route path="/customers/:customerId/edit" element={<CustomersEdit />} />
                            <Route path="/transactions" element={<TransactionsIndex />} />
                            <Route path="/transactions/create" element={<TransactionsCreate />} />
                            <Route path="/risk" element={<RiskIndex />} />
                        </Route>

                        <Route path="*" element={<NotFound />} />
                    </Routes>
                </BrowserRouter>
            </AuthProvider>
        </ToastProvider>
    )
}

const container = document.getElementById('app')
if (container) {
    createRoot(container).render(
        <StrictMode>
            <App />
        </StrictMode>,
    )
}
