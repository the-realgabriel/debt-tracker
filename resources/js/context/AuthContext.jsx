import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, ensureCsrfCookie, onUnauthorized } from '@/lib/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null)
    const [loading, setLoading] = useState(true)
    const [paystackConfigured, setPaystackConfigured] = useState(false)
    const [navContext, setNavContext] = useState(null)
    const [theme, setTheme] = useState(() => {
        if (typeof window === 'undefined') {
            return 'light'
        }

        return window.localStorage.getItem('keel-theme') || 'light'
    })

    useEffect(() => {
        const root = document.documentElement
        if (theme === 'dark') {
            root.classList.add('dark')
        } else {
            root.classList.remove('dark')
        }
        window.localStorage.setItem('keel-theme', theme)
    }, [theme])

    const applySessionPayload = useCallback((payload) => {
        setUser(payload?.user ?? null)
        setPaystackConfigured(Boolean(payload?.paystack?.configured))
        setNavContext(payload?.nav_context ?? null)
    }, [])

    const refreshSession = useCallback(async () => {
        try {
            const data = await api.get('/api/v1/session', { ignoreUnauthorized: true })
            applySessionPayload(data)
            return data
        } catch {
            setUser(null)
            setNavContext(null)
            return null
        } finally {
            setLoading(false)
        }
    }, [applySessionPayload])

    useEffect(() => {
        refreshSession()
    }, [refreshSession])

    useEffect(() => {
        return onUnauthorized(() => {
            setUser(null)
            setNavContext(null)
        })
    }, [])

    const login = useCallback(
        async (credentials) => {
            await ensureCsrfCookie()
            const data = await api.post('/api/v1/auth/login', credentials, { ignoreUnauthorized: true })
            applySessionPayload(data)
            return data
        },
        [applySessionPayload],
    )

    const register = useCallback(
        async (payload) => {
            await ensureCsrfCookie()
            const data = await api.post('/api/v1/auth/register', payload, { ignoreUnauthorized: true })
            applySessionPayload(data)
            return data
        },
        [applySessionPayload],
    )

    const logout = useCallback(async () => {
        try {
            await api.post('/api/v1/auth/logout', {})
        } finally {
            setUser(null)
            setNavContext(null)
        }
    }, [])

    const toggleTheme = useCallback(() => {
        setTheme((current) => (current === 'dark' ? 'light' : 'dark'))
    }, [])

    const value = useMemo(
        () => ({
            user,
            loading,
            paystackConfigured,
            navContext,
            setNavContext,
            theme,
            toggleTheme,
            login,
            register,
            logout,
            refreshSession,
        }),
        [user, loading, paystackConfigured, navContext, theme, toggleTheme, login, register, logout, refreshSession],
    )

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
    const ctx = useContext(AuthContext)
    if (!ctx) {
        throw new Error('useAuth must be used within AuthProvider')
    }

    return ctx
}
