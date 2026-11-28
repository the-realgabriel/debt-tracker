import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import AuthLayout from '@/layouts/AuthLayout'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { ApiError } from '@/lib/api'

function FieldError({ message }) {
    if (!message) {
        return null
    }

    return <p className="text-xs text-destructive">{message}</p>
}

export default function Login() {
    const navigate = useNavigate()
    const { login } = useAuth()
    const toast = useToast()

    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [remember, setRemember] = useState(false)
    const [errors, setErrors] = useState({})
    const [processing, setProcessing] = useState(false)

    const submit = async (event) => {
        event.preventDefault()
        setProcessing(true)
        setErrors({})

        try {
            await login({ email, password, remember })
            navigate('/dashboard', { replace: true })
        } catch (err) {
            if (err instanceof ApiError) {
                if (err.status === 429) {
                    toast.error('Too many login attempts. Please wait a moment and try again.')
                } else {
                    setErrors(err.fieldErrors())
                }
            } else {
                toast.error('Could not sign in. Please check your connection.')
            }
        } finally {
            setProcessing(false)
        }
    }

    return (
        <AuthLayout title="Sign in to Keel Ledger" description="Enter your credit-ops credentials to continue.">
            <form onSubmit={submit} className="space-y-4">
                <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs">
                    <div className="min-w-0">
                        <p className="font-medium text-foreground">Demo credentials</p>
                        <p className="truncate font-mono text-muted-foreground">admin@storeledger.test / password</p>
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            setEmail('admin@storeledger.test')
                            setPassword('password')
                            setErrors({})
                        }}
                    >
                        Fill
                    </Button>
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="email">Email</Label>
                    <Input
                        id="email"
                        type="email"
                        autoComplete="email"
                        autoFocus
                        value={email}
                        onChange={(e) => {
                            setEmail(e.target.value)
                            setErrors((prev) => ({ ...prev, email: undefined }))
                        }}
                    />
                    <FieldError message={errors.email} />
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="password">Password</Label>
                    <Input
                        id="password"
                        type="password"
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => {
                            setPassword(e.target.value)
                            setErrors((prev) => ({ ...prev, password: undefined }))
                        }}
                    />
                    <FieldError message={errors.password} />
                </div>

                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Checkbox
                        id="remember"
                        checked={remember}
                        onCheckedChange={(checked) => setRemember(checked === true)}
                    />
                    Keep me signed in on this browser
                </label>

                <Button type="submit" className="w-full" disabled={processing}>
                    {processing ? 'Signing in...' : 'Sign in'}
                </Button>

                <p className="text-center text-xs text-muted-foreground">
                    Need an operator account?{' '}
                    <Link to="/register" className="font-medium text-foreground underline underline-offset-4">
                        Create account
                    </Link>
                </p>
            </form>
        </AuthLayout>
    )
}
