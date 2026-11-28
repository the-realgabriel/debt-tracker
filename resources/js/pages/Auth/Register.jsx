import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import AuthLayout from '@/layouts/AuthLayout'
import { Button } from '@/components/ui/button'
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

export default function Register() {
    const navigate = useNavigate()
    const { register } = useAuth()
    const toast = useToast()

    const [name, setName] = useState('')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [passwordConfirmation, setPasswordConfirmation] = useState('')
    const [errors, setErrors] = useState({})
    const [processing, setProcessing] = useState(false)

    const submit = async (event) => {
        event.preventDefault()
        setProcessing(true)
        setErrors({})

        try {
            const res = await register({
                name,
                email,
                password,
                password_confirmation: passwordConfirmation,
            })
            toast.success(res.message || 'Account created.')
            navigate('/dashboard', { replace: true })
        } catch (err) {
            if (err instanceof ApiError) {
                setErrors(err.fieldErrors())
            } else {
                toast.error('Could not create account.')
            }
        } finally {
            setProcessing(false)
        }
    }

    return (
        <AuthLayout title="Create operator account" description="Set up credentials to manage corporate loan portfolios.">
            <form onSubmit={submit} className="space-y-4">
                <div className="space-y-1.5">
                    <Label htmlFor="name">Full name</Label>
                    <Input
                        id="name"
                        autoFocus
                        value={name}
                        onChange={(e) => {
                            setName(e.target.value)
                            setErrors((prev) => ({ ...prev, name: undefined }))
                        }}
                    />
                    <FieldError message={errors.name} />
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="email">Work email</Label>
                    <Input
                        id="email"
                        type="email"
                        autoComplete="email"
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
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => {
                            setPassword(e.target.value)
                            setErrors((prev) => ({ ...prev, password: undefined }))
                        }}
                    />
                    <FieldError message={errors.password} />
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="password_confirmation">Confirm password</Label>
                    <Input
                        id="password_confirmation"
                        type="password"
                        autoComplete="new-password"
                        value={passwordConfirmation}
                        onChange={(e) => setPasswordConfirmation(e.target.value)}
                    />
                </div>

                <Button type="submit" className="w-full" disabled={processing}>
                    {processing ? 'Creating account...' : 'Create account'}
                </Button>

                <p className="text-center text-xs text-muted-foreground">
                    Already have an account?{' '}
                    <Link to="/login" className="font-medium text-foreground underline underline-offset-4">
                        Sign in
                    </Link>
                </p>
            </form>
        </AuthLayout>
    )
}
