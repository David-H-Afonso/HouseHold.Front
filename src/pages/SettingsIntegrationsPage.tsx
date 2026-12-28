import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ConfirmActionDialog, Icon, ModuleHeader, ModuleState } from '@/components/Shared'
import type {
	HouseholdConnection,
	HouseholdConnectionStatus,
	HouseholdProviderId,
} from '@/models/api/Integrations'
import { integrationService } from '@/services'
import { BrandMark } from '@/components/Shared'
import { safeExternalUrl } from '@/utils'
import { useUserPreferences } from '@/contexts/useUserPreferences'
import { useAppSelector } from '@/store/hooks'
import { selectCurrentUser, selectIsAdmin } from '@/store/features/auth/selector'
import { KomgaConnectionPanel } from '@/features/tracking/components/KomgaConnectionPanel'
import './SettingsIntegrationsPage.scss'

type ConnectionAction = 'connect' | 'test' | 'disconnect'
type Banner = { tone: 'success' | 'warning' | 'error'; message: string }

const providerNames: Record<HouseholdProviderId, string> = {
	doit: 'DoIt',
	'games-database': 'Games Database',
	jellywatch: 'Jellywatch',
	'beast-vault': 'Beast Vault',
	'warcraft-archive': 'Warcraft Archive',
	trailquest: 'TrailQuest',
	mealagenda: 'MealAgenda',
}

const scopeNames: Record<string, string> = {
	'profile.read': 'View your profile',
	'tasks.read': 'View tasks',
	'tasks.complete': 'Complete tasks',
	'tasks.undo': 'Undo task completion',
	'tasks.create': 'Create tasks',
	'calendar.read': 'View calendar events',
	'games.read': 'View games',
	'games.status.write': 'Update game status',
	'activity.read': 'View activity',
	'upcoming.read': 'View upcoming media',
	'media.state.write': 'Update watch state',
	'media.rating.write': 'Update ratings',
	'pokemon.read': 'View Pokemon',
	'pokemon.favorite.write': 'Update favorites',
	'pokemon.notes.write': 'Update notes',
	'pokemon.download': 'Download original Pokemon files',
	'dashboard.read': 'View dashboard',
	'tracking.status.write': 'Update tracking status',
	'steps.read': 'View today’s steps and goal',
	'journey.read': 'View your current adventure',
	'mealplan.read': 'View your planned meals',
	'shopping.read': 'Count what is left to buy',
}

const statusLabels: Record<HouseholdConnectionStatus, string> = {
	Disconnected: 'Not linked',
	Connected: 'Account linked',
	Expired: 'Reconnect required',
	Error: 'Needs attention',
}

const safeErrors: Record<string, string> = {
	provider_not_configured: 'This application is not configured on the Household server.',
	provider_unavailable: 'The application could not be reached. Household retries automatically.',
	revocation_failed: 'The application could not be disconnected. Try again.',
	refresh_token_expired: 'Your connection expired. Reconnect to continue.',
	provider_grant_invalid: 'The application no longer accepts this authorization. Link the account again to continue.',
	token_unavailable: 'The saved connection can no longer be read. Reconnect to continue.',
	identity_validation_failed: 'The connected account could not be verified.',
	permission_missing: 'This connection is missing a permission. Reconnect to grant the latest access.',
}

const formatDate = (value: string | null | undefined, timeZone: string) => {
	if (!value) return null
	const date = new Date(value)
	return Number.isNaN(date.getTime()) ? null : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(date)
}

const readCallbackBanner = (): Banner | null => {
	const params = new URLSearchParams(window.location.search)
	const result = params.get('connection')
	const provider = params.get('provider') as HouseholdProviderId | null
	const reason = params.get('reason')
	if (!provider || !(provider in providerNames) || !result) return null

	if (result === 'connected') return { tone: 'success', message: `${providerNames[provider]} is now connected.` }
	if (reason === 'access_denied') return { tone: 'warning', message: `${providerNames[provider]} connection was cancelled.` }
	return { tone: 'error', message: `${providerNames[provider]} could not be connected. Please try again.` }
}

export const SettingsIntegrationsPage = () => {
	const { preferences } = useUserPreferences()
	const user = useAppSelector(selectCurrentUser)
	const isAdmin = useAppSelector(selectIsAdmin)
	const { hash } = useLocation()
	const [connections, setConnections] = useState<HouseholdConnection[]>([])
	const [loading, setLoading] = useState(true)
	const [error, setError] = useState<string | null>(null)
	const [actions, setActions] = useState<Partial<Record<HouseholdProviderId, ConnectionAction>>>({})
	const [banner, setBanner] = useState<Banner | null>(() => readCallbackBanner())
	const [disconnectTarget, setDisconnectTarget] = useState<HouseholdConnection | null>(null)
	const [disconnectError, setDisconnectError] = useState<string | null>(null)
	const [checkingAll, setCheckingAll] = useState(false)

	useEffect(() => {
		const params = new URLSearchParams(window.location.search)
		if (params.has('connection') || params.has('provider') || params.has('reason')) {
			params.delete('connection')
			params.delete('provider')
			params.delete('reason')
			const query = params.toString()
			window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`)
		}

		let mounted = true
		integrationService
			.connections()
			.then((data) => {
				if (mounted) setConnections(data)
			})
			.catch(() => {
				if (mounted) setError('Connected applications could not be loaded. Try again.')
			})
			.finally(() => {
				if (mounted) setLoading(false)
			})

		return () => {
			mounted = false
		}
	}, [])
	useEffect(() => {
		if (loading || !hash.startsWith('#connection-')) return
		document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'nearest' })
	}, [hash, loading])

	const setAction = (provider: HouseholdProviderId, action?: ConnectionAction) => {
		setActions((current) => ({ ...current, [provider]: action }))
	}

	const replaceConnection = (updated: HouseholdConnection) => {
		setConnections((current) => current.map((item) => (item.provider === updated.provider ? updated : item)))
	}

	const connect = async (connection: HouseholdConnection) => {
		setAction(connection.provider, 'connect')
		setError(null)
		try {
			const response = await integrationService.authorizeConnection(connection.provider)
			const authorizationUrl = new URL(response.authorizationUrl)
			const configuredOpenUrl = safeExternalUrl(connection.openUrl)
			if (!configuredOpenUrl) throw new Error('Provider URL is unavailable')
			const configuredOrigin = new URL(configuredOpenUrl).origin
			if ((authorizationUrl.protocol !== 'http:' && authorizationUrl.protocol !== 'https:')
				|| authorizationUrl.origin !== configuredOrigin
				|| authorizationUrl.username
				|| authorizationUrl.password) throw new Error('Unsafe URL')
			window.location.assign(authorizationUrl.toString())
		} catch {
			setError(`${connection.displayName} could not start the connection flow. Try again.`)
			setAction(connection.provider)
		}
	}

	const test = async (connection: HouseholdConnection) => {
		setAction(connection.provider, 'test')
		setError(null)
		try {
			const updated = await integrationService.testConnection(connection.provider)
			replaceConnection(updated)
			setBanner(
				updated.status === 'Connected'
					? { tone: 'success', message: `${updated.displayName} connection is working.` }
					: { tone: 'error', message: safeErrors[updated.lastError ?? ''] ?? `${updated.displayName} could not be verified.` }
			)
		} catch {
			setError(`${connection.displayName} could not be verified. Try again.`)
		} finally {
			setAction(connection.provider)
		}
	}

	const linked = connections.filter(connection => connection.status !== 'Disconnected')
	const checkAll = async () => {
		setCheckingAll(true)
		setError(null)
		setBanner(null)
		const results = await Promise.all(linked.map(async (connection) => {
			try {
				const updated = await integrationService.testConnection(connection.provider)
				replaceConnection(updated)
				return updated.status === 'Connected' ? null : connection.displayName
			} catch {
				return connection.displayName
			}
		}))
		const failed = results.filter((name): name is string => name !== null)
		setBanner(failed.length === 0
			? { tone: 'success', message: 'All linked accounts are working.' }
			: { tone: 'error', message: `Needs attention: ${failed.join(', ')}.` })
		setCheckingAll(false)
	}

	const disconnect = async (connection: HouseholdConnection, localOnly = false) => {
		setAction(connection.provider, 'disconnect')
		setDisconnectError(null)
		try {
			await integrationService.disconnect(connection.provider, localOnly)
			replaceConnection({
				...connection,
				status: 'Disconnected',
				accountDisplayName: null,
				accountId: null,
				grantedScopes: [],
				connectedAt: null,
				lastValidatedAt: null,
				lastError: null,
				persistentRefreshGrant: false,
				missingScopes: [],
			})
			setBanner({ tone: 'success', message: localOnly
				? `${connection.displayName} was removed from Household. If it still lists Household as linked, revoke it there too.`
				: `${connection.displayName} was disconnected.` })
			setDisconnectTarget(null)
		} catch {
			setDisconnectError(`${connection.displayName} did not confirm the disconnection. Try again later, or remove the link only from Household.`)
		} finally {
			setAction(connection.provider)
		}
	}

	const hostedCount = connections.filter(connection => connection.configured && connection.status !== 'Connected' && connection.hostedSettingsUrl).length
	return (
		<div className='page-stack integration-settings'>
			<ModuleHeader
				title='Account connections'
				description='Link the accounts Household reads. With a valid grant, Household renews access in the background.'
				actions={<>
					{linked.length > 0 && <button type='button' className='button-secondary' onClick={() => void checkAll()} disabled={checkingAll}>{checkingAll ? 'Checking…' : 'Check all'}</button>}
					<Link className='button-secondary' to='/settings/integrations#connection-komga'><Icon name='tracking' />Komga</Link>
				</>}
			/>
			<div className='connection-explainer'><Icon name='apps' /><div><strong>Account access and service health are separate.</strong><p>Check <Link to='/apps'>Apps</Link> for reachability. Set up Jellyfin and Seerr once in <Link to='/settings/apps?section=media'>Media access</Link>.</p></div></div>
			{user && <KomgaConnectionPanel key={user.userId} userId={user.userId} isAdmin={isAdmin} />}
			{hostedCount > 0 && <p className='connection-hosted'>Local preview: those apps accept authorization only on the published Household site. Authorizing there links your published account.</p>}

			{banner && (
				<div className={`connection-banner connection-banner--${banner.tone}`} role='status'>
					<span>{banner.message}</span>
					<button type='button' onClick={() => setBanner(null)} aria-label='Dismiss message'>
						Dismiss
					</button>
				</div>
			)}
			{error && <p className='connection-banner connection-banner--error' role='alert'>{error}</p>}

			{loading ? (
				<ModuleState kind='loading' title='Loading connections'>Reading accounts and permissions.</ModuleState>
			) : (
				<section className='connection-directory' aria-label='Available applications'>
					{connections.map((connection) => {
						const action = actions[connection.provider]
						const hasGrant = connection.status !== 'Disconnected'
						const hostedSettings = safeExternalUrl(connection.hostedSettingsUrl)
						const openUrl = safeExternalUrl(connection.openUrl)
						const lastValidated = formatDate(connection.lastValidatedAt, preferences.timezone)
						const connectedAt = formatDate(connection.connectedAt, preferences.timezone)
						const serviceState = connection.lastError === 'provider_unavailable' ? 'Unreachable · retrying' : null
						const keptGrant = connection.persistentRefreshGrant && (connection.status === 'Connected' || serviceState !== null)
						const missingScopes = connection.configured && connection.status === 'Connected' ? connection.missingScopes ?? [] : []
						const status = !connection.configured ? 'Not configured' : serviceState ?? (hostedSettings && !hasGrant ? 'Not linked locally' : statusLabels[connection.status])

						return (
							<article className='connection-card' key={connection.provider} id={`connection-${connection.provider}`}>
								<header className='connection-card__header'>
									<BrandMark provider={connection.provider} />
									<div>
										<h2>{connection.displayName}</h2>
										<span className={`connection-state connection-state--${serviceState ? 'error' : connection.status.toLowerCase()}`}>
											{status}
										</span>
									</div>
								</header>

								<div className='connection-card__body'>
									{!connection.configured && <p className='muted'>Set up this service on the Household server to connect an account.</p>}
									{connection.configured && !hasGrant && !hostedSettings && <p className='muted'>Authorize Household to use your account.</p>}
									{connection.accountDisplayName && (
										<div className='connection-account'>
											<span>Connected account</span>
											<strong>{connection.accountDisplayName}</strong>
											<span>{connection.persistentRefreshGrant ? 'No time-based expiry · revocable' : 'Renews automatically'}</span>
										</div>
									)}
									{connection.lastError && (
										<p className='connection-card__error'>{safeErrors[connection.lastError] ?? 'This connection needs attention.'}</p>
									)}
									{missingScopes.length > 0 && (
										<p className='connection-card__upgrade'>New access available: {missingScopes.map((scope) => scopeNames[scope] ?? scope).join(', ')}.</p>
									)}
									{connection.grantedScopes.length > 0 && (
										<details className='connection-permissions'>
											<summary>Allowed access ({connection.grantedScopes.length})</summary>
											<ul>
												{connection.grantedScopes.map((scope) => <li key={scope}>{scopeNames[scope] ?? scope}</li>)}
											</ul>
										</details>
									)}
									{(connectedAt || lastValidated) && (
										<p className='connection-card__meta'>
											{lastValidated ? `Last checked ${lastValidated}` : `Connected ${connectedAt}`}
										</p>
									)}
								</div>

								<footer className='connection-card__actions'>
									{openUrl && (
											<a href={openUrl} target='_blank' rel='noopener noreferrer'>Open app <Icon name='external' /></a>
									)}
									{hasGrant && (
										<button type='button' onClick={() => test(connection)} disabled={Boolean(action)}>
										{action === 'test' ? 'Checking…' : 'Test'}
										</button>
									)}
									{connection.configured && (!keptGrant || missingScopes.length > 0) && (hostedSettings ? <a className='connection-card__primary' href={hostedSettings} target='_blank' rel='noopener noreferrer'>Open published settings <Icon name='external' /></a> : <button
										type='button'
										className='connection-card__primary'
										onClick={() => connect(connection)}
									disabled={Boolean(action)}
									>
									{action === 'connect' ? 'Opening…' : missingScopes.length > 0 ? 'Update access' : hasGrant ? 'Reconnect' : 'Link account'}
									</button>)}
									{hasGrant && (
										<button type='button' className='connection-card__danger' onClick={() => { setDisconnectError(null); setDisconnectTarget(connection) }} disabled={Boolean(action)}>
											{action === 'disconnect' ? 'Disconnecting...' : 'Disconnect'}
										</button>
									)}
								</footer>
							</article>
						)
					})}
				</section>
			)}
			{disconnectTarget && <ConfirmActionDialog
				open
				title={`Disconnect ${disconnectTarget.displayName}?`}
				description='Household will stop reading this account. You can connect it again from Integrations.'
				confirmLabel='Disconnect'
				busy={actions[disconnectTarget.provider] === 'disconnect'}
				error={disconnectError}
				onCancel={() => { setDisconnectTarget(null); setDisconnectError(null) }}
				onConfirm={() => void disconnect(disconnectTarget)}
			>
				{disconnectError && <button type='button' className='button-secondary' disabled={actions[disconnectTarget.provider] === 'disconnect'} onClick={() => void disconnect(disconnectTarget, true)}>Remove only from Household</button>}
			</ConfirmActionDialog>}
		</div>
	)
}
