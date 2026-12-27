import { environment } from '@/environments'
import { store } from '@/store'
import { forceLogout, requirePasswordChange, setTokens } from '@/store/features/auth/authSlice'
import { persistor } from '@/store'
import { router } from '@/navigation/router'

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

type SafeErrorPayload = {
	code?: unknown
	detail?: unknown
	reconcilable?: unknown
}

const safeMessageForStatus = (status: number) => {
	const safeMessages: Record<number, string> = {
		400: 'The request could not be completed. Check the information and try again.',
		403: 'You do not have permission to perform this action.',
		404: 'The requested resource was not found.',
		409: 'The request conflicts with the current state. Refresh and try again.',
		429: 'Too many requests. Wait a moment and try again.',
	}
	return safeMessages[status] ?? (status >= 500 ? 'The service is temporarily unavailable.' : 'The request could not be completed.')
}

export class ApiError extends Error {
	readonly status: number
	readonly code?: string
	readonly detail?: string
	readonly reconcilable: boolean

	constructor({ status, code, detail, reconcilable = false, message }: { status: number; code?: string; detail?: string; reconcilable?: boolean; message?: string }) {
		super(message ?? safeMessageForStatus(status))
		this.name = 'ApiError'
		this.status = status
		this.code = code
		this.detail = detail
		this.reconcilable = reconcilable
	}
}

export const isApiError = (value: unknown): value is ApiError => value instanceof ApiError

// ── Logout handler ──────────────────────────────────────────────────────

let isHandlingUnauthorized = false
const pendingRequests = new Set<AbortController>()
const REDIRECT_DELAY_MS = 100

export const handleUnauthorizedAccess = () => {
	if (isHandlingUnauthorized) return
	isHandlingUnauthorized = true

	pendingRequests.forEach((ctrl) => {
		try {
			ctrl.abort('Session expired')
		} catch {
			/* ignore */
		}
	})
	pendingRequests.clear()

	if (!window.location.pathname.includes('/login')) {
		const news = /^\/noticias\/?$/.test(window.location.pathname)
			? { pathname: '/noticias/', search: window.location.search }
			: undefined
		store.dispatch(forceLogout())
		void persistor.purge().catch(() => { /* In-memory credentials are already cleared. */ })
		sessionStorage.clear()
		try {
			localStorage.removeItem('persist:root')
		} catch {
			/* ignore */
		}
		setTimeout(() => {
			isHandlingUnauthorized = false
			router.navigate(news ? '/noticias/entrar' : '/login', news ? { replace: true, state: { from: news } } : undefined)
		}, REDIRECT_DELAY_MS)
	} else {
		isHandlingUnauthorized = false
	}
}

// ── Refresh token lock ───────────────────────────────────────────────────
// One concurrent refresh at most

type RefreshOutcome = 'refreshed' | 'expired' | 'unavailable' | 'superseded'
let activeRefresh: { token: string; promise: Promise<RefreshOutcome> } | null = null

/** Another tab may have renewed the session already: its token is in the storage they share. */
const adoptNewerTokens = (current: string): string => {
	try {
		const root = JSON.parse(localStorage.getItem('persist:root') ?? '{}')
		const saved = typeof root.auth === 'string' ? JSON.parse(root.auth) : null
		const sameUser = saved?.user?.userId === store.getState().auth.user?.userId
		if (!sameUser || !saved?.refreshToken || !saved.accessToken || saved.refreshToken === current) return current
		store.dispatch(setTokens({ accessToken: saved.accessToken, refreshToken: saved.refreshToken }))
		return saved.refreshToken
	} catch {
		return current
	}
}

const tryRefreshToken = async (): Promise<RefreshOutcome> => {
	const known = store.getState().auth.refreshToken
	if (!known) return 'expired'
	if (activeRefresh?.token === known) return activeRefresh.promise
	const refreshToken = adoptNewerTokens(known)
	if (activeRefresh?.token === refreshToken) return activeRefresh.promise

	const promise = (async (): Promise<RefreshOutcome> => {
		try {
			const url = `${environment.baseUrl}${environment.apiRoutes.auth.refresh}`
			const res = await fetch(url, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ refreshToken }),
				signal: AbortSignal.timeout(10_000),
			})
			if (store.getState().auth.refreshToken !== refreshToken) return 'superseded'
			if (!res.ok) return [400, 401, 403].includes(res.status) ? 'expired' : 'unavailable'
			const data = await res.json()
			if (store.getState().auth.refreshToken !== refreshToken) return 'superseded'
			if (typeof data?.accessToken !== 'string' || typeof data?.refreshToken !== 'string') return 'unavailable'
			store.dispatch(setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken }))
			return 'refreshed'
		} catch {
			return 'unavailable'
		} finally {
			if (activeRefresh?.token === refreshToken) activeRefresh = null
		}
	})()
	activeRefresh = { token: refreshToken, promise }
	return promise
}

// ── Helpers ───────────────────────────────────────────────────────────────────

type QueryParams = Record<string, string | number | boolean | undefined | null>

const buildQueryString = (params?: QueryParams): string => {
	if (!params) return ''
	const pairs = Object.entries(params)
		.filter(([, v]) => v !== null && v !== undefined)
		.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
	return pairs.length ? `?${pairs.join('&')}` : ''
}

const parseResponse = async (res: Response): Promise<any> => {
	if (res.status === 204 || res.headers.get('content-length') === '0') return undefined
	const ct = res.headers.get('content-type') ?? ''
	if (ct.includes('application/json') || ct.includes('+json')) {
		try { return await res.json() }
		catch { return undefined }
	}
	if (ct.includes('text/')) return res.text()
	return res.blob()
}

// ── Main customFetch ──────────────────────────────────────────────────────────────

type CustomFetchOptions = {
	method?: HttpMethod
	headers?: Record<string, string>
	body?: any
	params?: QueryParams
	signal?: AbortSignal
	keepalive?: boolean
	timeoutMs?: number
	baseURL?: string
	onResponse?: (response: Response) => void
	/** Internal: skip the one-retry-after-refresh to avoid infinite loops */
	_skipRefresh?: boolean
}

export const customFetch = async <T = any>(
	endpoint: string,
	options: CustomFetchOptions = {}
): Promise<T> => {
	const {
		method = 'GET',
		headers: extraHeaders = {},
		body,
		params,
		signal: callerSignal,
		keepalive,
		timeoutMs = environment.api.timeout,
		baseURL = environment.baseUrl,
		onResponse,
		_skipRefresh = false,
	} = options

	const base = baseURL.replace(/\/+$/, '')
	const versionedPrefix = endpoint.startsWith('/v1/') && !base.endsWith('/api') ? '/api' : ''
	const url = base + versionedPrefix + endpoint + buildQueryString(params)

	const controller = new AbortController()
	pendingRequests.add(controller)
	const cancelFromCaller = () => controller.abort(callerSignal?.reason)
	if (callerSignal) {
		if (callerSignal.aborted) cancelFromCaller()
		else callerSignal.addEventListener('abort', cancelFromCaller, { once: true })
	}
	const timeout = window.setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), timeoutMs)

	const { accessToken, user } = store.getState().auth

	const isJsonBody =
		body !== undefined &&
		typeof body === 'object' &&
		!(body instanceof FormData) &&
		!(body instanceof Blob)

	const requestHeaders: Record<string, string> = {
		...extraHeaders,
		...(accessToken && { Authorization: `Bearer ${accessToken}` }),
		...(isJsonBody && { 'Content-Type': 'application/json' }),
	}

	const init: RequestInit = {
		method,
		headers: requestHeaders,
		signal: controller.signal,
		keepalive,
		...(body !== undefined && method !== 'GET'
			? { body: isJsonBody ? JSON.stringify(body) : body }
			: {}),
	}

	try {
		const res = await fetch(url, init)
		onResponse?.(res)
		const data = await parseResponse(res)

		if (!res.ok) {
			const payload = data && typeof data === 'object' && !(data instanceof Blob) ? data as SafeErrorPayload : undefined
			const code = typeof payload?.code === 'string' ? payload.code : undefined
			const detail = typeof payload?.detail === 'string' ? payload.detail.slice(0, 1000) : undefined
			const reconcilable = payload?.reconcilable === true

			if (res.status === 403 && code === 'password_change_required') {
				store.dispatch(requirePasswordChange())
				if (window.location.pathname !== '/change-password') void router.navigate('/change-password', { replace: true })
				throw new ApiError({ status: res.status, code, reconcilable, message: 'Change your temporary password to continue.' })
			}

			if (res.status === 401 && !_skipRefresh && !store.getState().auth.requiresPasswordChange) {
				const sameUser = () => user?.userId === store.getState().auth.user?.userId
				const outcome = !sameUser() ? 'superseded' : accessToken && store.getState().auth.accessToken !== accessToken ? 'refreshed' : await tryRefreshToken()
				if (outcome === 'refreshed' && sameUser() && !controller.signal.aborted)
					return customFetch<T>(endpoint, { ...options, _skipRefresh: true })
				if (outcome === 'expired' && sameUser()) {
					handleUnauthorizedAccess()
					throw new ApiError({ status: 401, code: 'session_expired', message: 'Session expired. Sign in again.' })
				}
				throw new ApiError({ status: 503, code: 'session_refresh_unavailable', message: 'Household could not renew the session. Try again when the server is available.' })
			}

			throw new ApiError({ status: res.status, code, detail, reconcilable })
		}

		return data as T
	} catch (err) {
		if (err instanceof Error && err.name === 'TimeoutError') throw new ApiError({ status: 0, code: 'request_timeout', reconcilable: method !== 'GET', message: 'The request timed out.' })
		if (err instanceof Error && err.name === 'AbortError') throw new ApiError({ status: 0, code: 'request_cancelled', message: 'Request cancelled.' })
		throw err
	} finally {
		window.clearTimeout(timeout)
		callerSignal?.removeEventListener('abort', cancelFromCaller)
		pendingRequests.delete(controller)
	}
}
