import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import AppLayout from '@/layouts/AppLayout'
import CustomerForm from '@/components/CustomerForm'
import LoadingState from '@/components/LoadingState'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { api } from '@/lib/api'

export default function CustomersEdit() {
    const { customerId } = useParams()
    const navigate = useNavigate()
    const { refreshSession } = useAuth()
    const toast = useToast()

    const [customer, setCustomer] = useState(null)
    const [loading, setLoading] = useState(true)
    const [deleting, setDeleting] = useState(false)

    const loadCustomer = useCallback(async () => {
        try {
            const res = await api.get(`/api/v1/customers/${customerId}`)
            setCustomer(res.data)
        } catch (err) {
            toast.error(err.message || 'Organization not found.')
            navigate('/customers', { replace: true })
        } finally {
            setLoading(false)
        }
    }, [customerId, navigate, toast])

    useEffect(() => {
        loadCustomer()
    }, [loadCustomer])

    const handleUpdate = async (payload) => {
        const res = await api.put(`/api/v1/customers/${customerId}`, payload)
        toast.success(res.message || 'Organization updated.')
        await refreshSession()
        navigate(`/customers/${customerId}`)
    }

    const handleDelete = async () => {
        if (!window.confirm('Delete this organization and all associated ledger, mandate, and financial records?')) {
            return
        }

        setDeleting(true)
        try {
            const res = await api.delete(`/api/v1/customers/${customerId}`)
            toast.success(res.message || 'Organization removed.')
            await refreshSession()
            navigate('/customers', { replace: true })
        } catch (err) {
            toast.error(err.message || 'Could not remove organization.')
            setDeleting(false)
        }
    }

    return (
        <AppLayout
            title={customer ? `Edit ${customer.name}` : 'Edit Organization'}
            description="Update entity details, facility credit limit, and monthly repayment schedule."
            backHref={customer ? `/customers/${customer.id}` : '/customers'}
            backLabel={customer?.name || 'Organizations'}
        >
            {loading || !customer ? (
                <LoadingState label="Loading organization..." />
            ) : (
                <>
                    <Card className="max-w-2xl">
                        <CardHeader>
                            <CardTitle>Organization Details</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <CustomerForm
                                customer={customer}
                                onSubmit={handleUpdate}
                                submitLabel="Save changes"
                            />
                        </CardContent>
                    </Card>

                    <Card className="max-w-2xl border-destructive/40">
                        <CardHeader>
                            <CardTitle className="text-destructive">Delete Organization</CardTitle>
                            <CardDescription>
                                Permanently removes this organization, its loan ledger, mandates, and financial records.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Button variant="destructive" disabled={deleting} onClick={handleDelete}>
                                {deleting ? 'Deleting...' : 'Delete organization'}
                            </Button>
                        </CardContent>
                    </Card>
                </>
            )}
        </AppLayout>
    )
}
