import { useCallback, useEffect, useState } from 'react'
import { useUserPreferences } from '@/contexts/useUserPreferences'
import type { UserSessionDto } from '@/models/api/Auth'
import { authService } from '@/services'
import { describeDevice } from '@/utils/describeDevice'

export const SessionsSection = () => {
	const { preferences } = useUserPreferences()
	const [sessions, setSessions] = useState<UserSessionDto[] | null>(null)
	const [error, setError] = useState<string | null>(null)
	const [busy, setBusy] = useState(false)
	const formatDate = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: preferences.timezone }).format(new Date(value))

	const load = useCallback(async () => {
		try {
			setSessions(await authService.getSessions())
			setError(null)
		} catch {
			setError('Your sessions could not be loaded.')
		}
	}, [])

	useEffect(() => { void load() }, [load])

	const close = async (action: () => Promise<void>) => {
		setBusy(true)
		try {
			await action()
			await load()
		} catch {
			setError('The session could not be closed.')
		} finally {
			setBusy(false)
		}
	}

	return <section className='settings-section'>
		<div><h3>Open sessions</h3><p>Every device stays signed in for a year. Close the ones you no longer use.</p></div>
		<div className='settings-sessions'>
			{error && <p className='error-banner' role='alert'>{error}</p>}
			{!sessions && !error && <p role='status'>Loading sessions…</p>}
			{sessions && <ul>
				{sessions.map((session) => {
					const device = describeDevice(session.device) ?? 'Unknown device'
					return <li key={session.id}>
						<div><strong>{device}</strong><small>Started {formatDate(session.startedAt)} · Last used {formatDate(session.lastUsedAt)}</small></div>
						{session.isCurrent
							? <span>This session</span>
							: <button type='button' className='button-secondary' disabled={busy} aria-label={`Close session on ${device}`} onClick={() => void close(() => authService.closeSession(session.id))}>Close</button>}
					</li>
				})}
			</ul>}
			{sessions?.some((session) => !session.isCurrent) && <button type='button' className='button-secondary' disabled={busy} onClick={() => void close(() => authService.closeOtherSessions())}>Close the others</button>}
		</div>
	</section>
}
