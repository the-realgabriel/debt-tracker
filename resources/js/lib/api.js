let csrfMetaToken =
    typeof document !== 'undefined'
        ? document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ?? null
        : null

const unauthorizedListeners = new Set()

export function setCsrfToken(token) {
    if (!token) {
        return
    }

    csrfMetaToken = token

    if (typeof document !== 'undefined') {
        const meta = document.querySelector('meta[name="csrf-token"]')
        if (meta) {
            meta.setAttribute('content', token)
        }
    }
}

export function onUnauthorized(listener) {
    unauthorizedListeners.add(listener)

    return () => {
        unauthorizedListeners.delete(listener)
    }
}

function readCookie(name) {
    if (typeof document === 'undefined') {
        return null
    }

    const match = document.cookie
        .split('; ')
        .find((row) => row.startsWith(`${name}=`))

    if (!match) {
        return null
    }

    return decodeURIComponent(match.slice(name.length + 1))
}

export class ApiError extends Error {
    constructor(message, status, errors = {}, payload = null) {
        super(message)
        this.name = 'ApiError'
        this.status = status
        this.errors = errors ?? {}
        this.payload = payload
    }

    fieldErrors() {
        const normalized = {}

        for (const [key, value] of Object.entries(this.errors)) {
            normalized[key] = Array.isArray(value) ? value[0] : String(value)
        }

        return normalized
    }
}

export async function ensureCsrfCookie() {
    const response = await fetch('/api/v1/csrf-cookie', {
        method: 'GET',
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
        },
    })

    if (response.ok) {
        const data = await response.json().catch(() => null)
        if (data?.csrf_token) {
            setCsrfToken(data.csrf_token)
        }
    }
}

async function request(path, options = {}, retriedCsrf = false) {
    const method = (options.method ?? 'GET').toUpperCase()
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData

    const headers = {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(options.headers ?? {}),
    }

    if (!isFormData && options.body !== undefined && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json'
    }

    if (method !== 'GET' && method !== 'HEAD') {
        const xsrfCookie = readCookie('XSRF-TOKEN')
        if (xsrfCookie) {
            headers['X-XSRF-TOKEN'] = xsrfCookie
        } else if (csrfMetaToken) {
            headers['X-CSRF-TOKEN'] = csrfMetaToken
        }
    }

    const body =
        options.body === undefined || isFormData || typeof options.body === 'string'
            ? options.body
            : JSON.stringify(options.body)

    const response = await fetch(path, {
        ...options,
        method,
        headers,
        body,
        credentials: 'same-origin',
    })

    if (response.status === 419 && !retriedCsrf) {
        await ensureCsrfCookie()

        return request(path, options, true)
    }

    const payload =
        response.status === 204
            ? null
            : await response.json().catch(() => null)

    if (payload?.csrf_token) {
        setCsrfToken(payload.csrf_token)
    }

    if (!response.ok) {
        if (response.status === 401 && !options.ignoreUnauthorized) {
            unauthorizedListeners.forEach((listener) => listener())
        }

        const message =
            payload?.message ||
            `Request failed with status ${response.status}.`

        throw new ApiError(message, response.status, payload?.errors ?? {}, payload)
    }

    return payload
}

export const api = {
    get: (path, options = {}) => request(path, { ...options, method: 'GET' }),
    post: (path, body, options = {}) => request(path, { ...options, method: 'POST', body }),
    put: (path, body, options = {}) => request(path, { ...options, method: 'PUT', body }),
    patch: (path, body, options = {}) => request(path, { ...options, method: 'PATCH', body }),
    delete: (path, options = {}) => request(path, { ...options, method: 'DELETE' }),
}
