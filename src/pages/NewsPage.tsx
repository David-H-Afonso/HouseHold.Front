import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAppSelector } from '@/store/hooks'
import { selectCurrentUser } from '@/store/features/auth/selector'
import { customFetch } from '@/utils/customFetch'
import { isStandalone, promptNewsInstall } from '@/utils/installApp'

const readerUrl = '/noticias-servicio/reader.js'

type NewsOptions = { method?: 'PUT'; body?: object; signal?: AbortSignal; keepalive?: boolean }
type NewsModule = {
	mountReader: (target: HTMLElement, options: {
		request: (path: string, options?: NewsOptions) => Promise<unknown>
		install: typeof promptNewsInstall | null
		standalone: boolean
	}) => Promise<() => void>
}

const requestNews = (path: string, options: NewsOptions = {}) => customFetch(path, {
	...options,
	baseURL: '/noticias-servicio',
	headers: options.method === 'PUT' ? { 'X-Noticias-Client': '1' } : undefined,
})

export const NewsPage = () => {
	const target = useRef<HTMLDivElement>(null)
	const userId = useAppSelector(selectCurrentUser)?.userId
	const [failure, setFailure] = useState(false)

	useEffect(() => {
		const host = target.current
		if (!host) return
		let closed = false
		let dispose: (() => void) | undefined
		void (async () => {
			try {
				const { mountReader } = await import(/* @vite-ignore */ readerUrl) as NewsModule
				if (closed) return
				const standalone = isStandalone()
				const install = standalone ? null : promptNewsInstall
				const cleanup = await mountReader(host, { request: requestNews, install, standalone })
				if (closed) cleanup()
				else dispose = cleanup
			} catch {
				if (!closed) setFailure(true)
			}
		})()
		return () => {
			closed = true
			dispose?.()
		}
	}, [userId])

	if (failure) return <main className='auth-gate-page' lang='es'>
		<section className='auth-gate-card' aria-labelledby='news-unavailable'>
			<h1 id='news-unavailable'>Noticias no está disponible</h1>
			<p>No se pudo abrir la edición. Tu sesión de Household sigue disponible.</p>
			<button className='button-primary' type='button' onClick={() => window.location.reload()}>Reintentar</button>
			<Link to='/dashboard'>Volver a Household</Link>
		</section>
	</main>

	return <div ref={target} lang='es'><div className='route-loading' role='status'><span />Abriendo Noticias…</div></div>
}
