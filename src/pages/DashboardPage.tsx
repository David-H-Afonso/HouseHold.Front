import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BrandMark, ExternalProviderLink, HorizontalScroller, Icon, TodayTaskActionRow } from '@/components/Shared'
import { FallbackImage } from '@/components/Shared/FallbackImage'
import { useDashboardReadings } from '@/hooks/useDashboardReadings'
import { useUserPreferences } from '@/contexts/useUserPreferences'
import type { AppLauncherItem } from '@/models/api/Apps'
import type { GameModuleItem } from '@/models/api/Games'
import type { JellyfinModuleResponse, WorkflowRun, WorkflowsResponse } from '@/models/api/Operations'
import type { CalendarEvent } from '@/models/api/Calendar'
import type { PokemonModuleItem, TodayModuleResponse, MealAgendaSummary, TodayTask, TrailQuestSummary, UpcomingMedia, WarcraftWeeklyResponse } from '@/models/api/Modules'
import { dashboardSections, type DashboardWidgetId, type DashboardWidgetPreference } from '@/models/api/Preferences'
import type { HouseholdProviderId } from '@/models/api/Integrations'
import { moduleService } from '@/services'
import type { DashboardReading } from '@/services/DashboardService'
import { safeExternalUrl } from '@/utils'
import './DashboardPage.scss'

const widgetState = <T,>(reading?: DashboardReading) => ({
	loading: !reading || reading.state === 'pending',
	data: reading?.data as T | null | undefined,
	error: reading?.state === 'unavailable',
	stale: reading?.state === 'stale',
	errorCode: reading?.errorCode,
	lastSuccessAt: reading?.lastSuccessAt,
})

const readingMessages: Record<string, [string, string]> = {
	provider_reconnect_required: ['Connect your account', 'Authorize this provider in Settings to use this card.'],
	provider_link_hosted: ['Authorization available on the published site', 'This provider does not accept a localhost callback.'],
	provider_scope_missing: ['Permission missing', 'Review the permissions granted to Household.'],
	permission_missing: ['Permission missing', 'Review the permissions granted to Household.'],
	provider_not_configured: ['Provider not configured', 'The server connection must be configured first.'],
	jellyfin_user_not_mapped: ['Link your Jellyfin profile', 'Choose your Jellyfin user in Apps & providers.'],
	jellyfin_not_configured: ['Jellyfin not configured', 'Ask your administrator to configure the server connection.'],
	provider_timeout: ['Provider timed out', 'Household will retry automatically.'],
}

const setupWidgets: Partial<Record<DashboardWidgetId, { label: string; to: string }>> = {
	today: { label: 'DoIt', to: '/settings/integrations#connection-doit' },
	calendar: { label: 'DoIt', to: '/settings/integrations#connection-doit' },
	games: { label: 'Games Database', to: '/settings/integrations#connection-games-database' },
	jellywatch: { label: 'Jellywatch', to: '/settings/integrations#connection-jellywatch' },
	jellyfin: { label: 'Jellyfin', to: '/settings/apps' },
	warcraft: { label: 'Warcraft Archive', to: '/settings/integrations#connection-warcraft-archive' },
	mealagenda: { label: 'MealAgenda', to: '/settings/integrations#connection-mealagenda' },
	trailquest: { label: 'TrailQuest', to: '/settings/integrations#connection-trailquest' },
	pokemon: { label: 'Beast Vault', to: '/settings/integrations#connection-beast-vault' },
}
const setupErrors = new Set(['provider_reconnect_required', 'provider_link_hosted', 'provider_scope_missing', 'permission_missing', 'provider_not_configured', 'jellyfin_user_not_mapped', 'jellyfin_not_configured'])
const upcomingDate = (item: UpcomingMedia) => {
	const fullUtc = item.airTimeUtc ? new Date(item.airTimeUtc) : null
	if (fullUtc && !Number.isNaN(fullUtc.getTime())) return fullUtc
	return new Date(`${item.airDate}T${item.airTime ?? '12:00:00'}`)
}
const formatUpcomingDate = (item: UpcomingMedia, timeZone: string) => {
	const parts = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).formatToParts(upcomingDate(item))
	const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ''
	return `${value('weekday').replace(/\.$/, '')} ${value('day')}, ${value('hour')}:${value('minute')}`
}
const normalize = (value: string) => value.replace(/[\s_-]/g, '').toLowerCase()
const canonicalWarcraftStatus = (value: string) => ({ completedlastday: 'lastday', completedlastweek: 'lastweek' })[normalize(value)] ?? normalize(value)
const statusLabel = (value: string) => ({ notstarted: 'Not started', inprogress: 'In progress', lastday: 'Last day', lastweek: 'Last week', finished: 'Finished', pending: 'Pending' })[canonicalWarcraftStatus(value)] ?? value
const warcraftNextStatuses = (item: WarcraftWeeklyResponse['items'][number]) => {
	const status = canonicalWarcraftStatus(item.status)
	const base: Record<string, string[]> = {
		notstarted: ['Pending'], pending: ['NotStarted', 'InProgress'], inprogress: ['Pending', 'Finished'],
		finished: ['NotStarted', 'InProgress'], lastday: ['NotStarted', 'Finished'], lastweek: ['NotStarted', 'Finished'],
	}
	const next = [...(base[status] ?? [])]
	if (status === 'finished' && item.period?.toLowerCase() === 'daily') next.push('LastDay')
	if (status === 'finished' && item.period?.toLowerCase() === 'weekly') next.push('LastWeek')
	return next
}
const decimal = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 1 })
const workflowState = (run: WorkflowRun) => run.status === 'completed' ? (run.conclusion ?? 'unknown') : (run.status ?? 'unknown')
type TrackingNotice = { id: string; title: string; value: string; kind: string; detail?: string }
const calendarEventTime = (event: CalendarEvent, timeZone: string) => event.isAllDay ? 'All day' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(event.startAtUtc))
const workflowDuration = (run: WorkflowRun) => {
	if (!run.startedAt) return null
	const start = new Date(run.startedAt).getTime()
	const end = run.completedAt ? new Date(run.completedAt).getTime() : Date.now()
	if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null
	const seconds = Math.round((end - start) / 1000)
	return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}

const WidgetShell = ({ id, title, accessibleLabel, provider, providerId, providerUrl, link, children, state, size }: { id: DashboardWidgetId; title?: string; accessibleLabel?: string; provider: string; providerId?: HouseholdProviderId; providerUrl?: string | null; link?: string; children: ReactNode; state: ReturnType<typeof widgetState>; size: string }) => {
	const label = title ?? provider
	const [statusTitle, statusDescription] = readingMessages[state.errorCode ?? ''] ?? ['Provider unavailable', 'Household will retry automatically.']
	return <section className={`operational-widget operational-widget--${id} is-${size}`} aria-label={accessibleLabel ?? label}>
		<header className='widget-heading'><div>
			{title ? <><h3>{title}</h3><ExternalProviderLink className='provider-link' provider={providerId} href={providerUrl}>{provider}</ExternalProviderLink></>
				: <h3><ExternalProviderLink className='provider-link' provider={providerId} href={providerUrl}>{provider}</ExternalProviderLink></h3>}
		</div>{link && <Link className='widget-heading__open' to={link} aria-label={`View ${accessibleLabel ?? label} in Household`}>Open <Icon name='chevronRight' /></Link>}</header>
		{state.loading ? <div className='widget-skeleton' aria-label={`Preparing ${label}`}><i /><i /><i /></div> : state.error ? <div className='widget-state is-error'><strong>{statusTitle}</strong><span>{statusDescription}</span><Link to={setupWidgets[id]?.to ?? link ?? '/dashboard'}>Open {setupWidgets[id] ? 'connection settings' : label}</Link></div> : <>
			{state.stale && <p className='dashboard-reading-status'>Saved reading{state.lastSuccessAt ? ` · ${new Date(state.lastSuccessAt).toLocaleString()}` : ''}. Awaiting update.</p>}
			{children}
		</>}
	</section>
}

const DashboardWidgetSlot = ({ widget, children }: { widget: DashboardWidgetPreference; children: ReactNode }) => {
	return <div className={`dashboard-widget-slot dashboard-widget-slot--${widget.id} is-${widget.size}`}>
		{children}
	</div>
}

export const DashboardPage = () => {
	const navigate = useNavigate()
	const { preferences, ready } = useUserPreferences()
	const readings = useDashboardReadings(ready)
	const today = widgetState<TodayModuleResponse>(readings.data.today)
	const games = widgetState<GameModuleItem[]>(readings.data.games)
	const mediaReading = widgetState<UpcomingMedia[]>(readings.data.jellywatch)
	const warcraftReading = widgetState<WarcraftWeeklyResponse>(readings.data.warcraft)
	const apps = widgetState<AppLauncherItem[]>(readings.data['app-status'])
	const pokemonReading = widgetState<PokemonModuleItem[]>(readings.data.pokemon)
	const jellyfin = widgetState<JellyfinModuleResponse>(readings.data.jellyfin)
	const workflows = widgetState<WorkflowsResponse>(readings.data.workflows)
	const calendar = widgetState<CalendarEvent[]>(readings.data.calendar)
	const tracking = widgetState<TrackingNotice[]>(readings.data.tracking)
	const mealagenda = widgetState<MealAgendaSummary>(readings.data.mealagenda)
	const trailquest = widgetState<TrailQuestSummary>(readings.data.trailquest)
	const [pendingToday, setPendingToday] = useState(new Set<string>())
	const [todayError, setTodayError] = useState<string | null>(null)
	const [pendingWarcraft, setPendingWarcraft] = useState<Set<number | string>>(() => new Set())
	const [warcraftErrors, setWarcraftErrors] = useState<Record<string, string>>({})
	const [warcraftChanges, setWarcraftChanges] = useState<Record<string, { status: string; observedAt?: string | null }>>({})
	const [mediaRequestQuery, setMediaRequestQuery] = useState('')
	const orderedWidgets = [...preferences.widgets].filter((widget) => widget.visible).sort((left, right) => left.order - right.order)
	const needsGameFilters = orderedWidgets.some(widget => widget.id === 'games') && readings.data.games?.state === 'ready' && !preferences.gameStatusIds.length && !games.data?.length
	const needsSetup = (id: DashboardWidgetId) => Boolean(setupWidgets[id] && readings.data[id]?.state === 'unavailable' && setupErrors.has(readings.data[id]?.errorCode ?? ''))
	const setupRows = [...new Map(orderedWidgets.filter(widget => needsSetup(widget.id)).map(widget => {
		const destination = setupWidgets[widget.id]!
		return [destination.label, { ...destination, reason: readingMessages[readings.data[widget.id]!.errorCode!][0] }] as const
	})).values()]
	const visibleWidgets = orderedWidgets.filter(widget => !needsSetup(widget.id) && !(widget.id === 'games' && needsGameFilters))
	if (needsGameFilters) setupRows.push({ label: 'Games Database', reason: 'Choose status filters', to: '/settings/dashboard' })
	const successfulTimes = orderedWidgets.map(({ id }) => Date.parse(readings.data[id]?.lastSuccessAt ?? '')).filter(Number.isFinite)
	const lastUpdated = successfulTimes.length ? new Date(Math.max(...successfulTimes)) : null
	const now = new Date()
	const dateLabel = new Intl.DateTimeFormat(undefined, { timeZone: preferences.timezone, weekday: 'long', month: 'long', day: 'numeric' }).format(now)
	const [daily, library, services] = dashboardSections.map(section => visibleWidgets.filter(widget => section.widgets.includes(widget.id)))

	const updateToday = async (task: TodayTask, action: 'complete' | 'undo') => {
		if (pendingToday.has(task.occurrenceId) || today.stale) return
		setTodayError(null)
		setPendingToday(current => new Set(current).add(task.occurrenceId))
		try {
			const update = action === 'complete' ? moduleService.completeTodayOccurrence : moduleService.undoTodayOccurrence
			await update(task.occurrenceId, task.occurrenceDate, preferences.timezone)
			await readings.reload()
		} catch {
			setTodayError('DoIt could not confirm the action. Open Today to check its current status.')
		} finally {
			setPendingToday(current => { const next = new Set(current); next.delete(task.occurrenceId); return next })
		}
	}

	const updateWarcraft = async (item: WarcraftWeeklyResponse['items'][number], status: string) => {
		if (pendingWarcraft.has(item.id)) return
		setWarcraftErrors((current) => ({ ...current, [String(item.id)]: '' }))
		setPendingWarcraft((current) => new Set(current).add(item.id))
		try {
			const updated = await moduleService.updateWarcraftStatus(item.id, status)
			setWarcraftChanges(current => ({ ...current, [String(item.id)]: { status: updated.status, observedAt: warcraftReading.lastSuccessAt } }))
			await readings.reload()
		} catch {
			setWarcraftErrors((current) => ({ ...current, [String(item.id)]: 'Warcraft Archive did not confirm the status.' }))
		} finally {
			setPendingWarcraft((current) => { const next = new Set(current); next.delete(item.id); return next })
		}
	}
	const media = { ...mediaReading, data: [...(mediaReading.data ?? [])].sort((a, b) => upcomingDate(a).getTime() - upcomingDate(b).getTime()) }
	const pokemon = { ...pokemonReading, data: preferences.pokemonDashboardMode === 'recent'
		? [...(pokemonReading.data ?? [])].sort((left, right) => new Date(right.addedAt ?? 0).getTime() - new Date(left.addedAt ?? 0).getTime())
		: pokemonReading.data }
	const warcraft = { ...warcraftReading, data: warcraftReading.data && { ...warcraftReading.data, items: warcraftReading.data.items.map(item => {
		const change = warcraftChanges[String(item.id)]
		return change && change.observedAt === warcraftReading.lastSuccessAt ? { ...item, status: change.status } : item
	}) } }
	const visibleWorkflowRuns = (workflows.data?.repositories ?? []).filter((run) => preferences.repositoryVisibility[run.repository] !== false)
	const failedRuns = visibleWorkflowRuns.filter((run) => workflowState(run) === 'failure')
	const runningRuns = visibleWorkflowRuns.filter((run) => ['in_progress', 'queued', 'waiting', 'requested', 'pending'].includes(workflowState(run)))
	const latestSuccess = visibleWorkflowRuns.filter((run) => workflowState(run) === 'success').sort((left, right) => new Date(right.completedAt ?? right.startedAt ?? 0).getTime() - new Date(left.completedAt ?? left.startedAt ?? 0).getTime())[0]
	const workflowSummary = [...failedRuns, ...runningRuns, ...(latestSuccess ? [latestSuccess] : [])].filter((run, index, list) => list.findIndex((item) => item.repository === run.repository) === index).slice(0, 5)
	const widgetSize = (id: DashboardWidgetId) => orderedWidgets.find((widget) => widget.id === id)?.size ?? 'medium'
	const jellyfinItems = jellyfin.data?.continueWatching.length ? jellyfin.data.continueWatching : jellyfin.data?.nextUp ?? []
	const monitoredApps = (apps.data ?? []).filter(app => app.monitoringEnabled && !['Unknown', 'NotConfigured'].includes(app.healthStatus))
	const healthyApps = monitoredApps.filter(app => app.healthStatus === 'Healthy').length
	const appStatusItems = (apps.data ?? []).filter(app => app.favorite || app.monitoringEnabled && ['Degraded', 'Offline'].includes(app.healthStatus))
		.sort((a, b) => Number(['Degraded', 'Offline'].includes(b.healthStatus)) - Number(['Degraded', 'Offline'].includes(a.healthStatus)))
	const submitMediaRequestSearch = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		const query = mediaRequestQuery.trim().slice(0, 256)
		if (!query) return
		navigate(`/media/requests?${new URLSearchParams({ q: query }).toString()}`)
	}
	const content: Record<DashboardWidgetId, ReactNode> = {
		tracking: <WidgetShell id='tracking' provider='Seguimiento' title='Tracking updates' link='/seguimiento' state={tracking} size={widgetSize('tracking')}>
			{tracking.data?.length ? <ul className='tracking-dashboard-list'>{tracking.data.slice(0, tracking.stale ? 3 : widgetSize('tracking') === 'compact' ? 3 : 5).map(item => <li key={item.id}>
				<Link to={`/seguimiento?view=${item.kind === 'manga' ? 'manga' : ['version', 'software'].includes(item.kind) ? 'versions' : 'prices'}`}>
					<span className='tracking-dashboard-list__identity'><strong>{item.title}</strong>{item.detail && <small>{item.detail}</small>}</span>
					<span className='tracking-dashboard-list__value'>{item.value}</span>
				</Link>
			</li>)}</ul> : <p className='widget-empty'>No tracking updates in the saved reading.</p>}
		</WidgetShell>,
		'app-status': <section className='app-status-strip' aria-label='Application health'>
			<header><div><h3>Applications</h3><span>{monitoredApps.length ? `${healthyApps} of ${monitoredApps.length} checked healthy` : 'Catalog health'}</span></div><Link to='/apps' aria-label='Open the application catalog in Household'>Open catalog<Icon name='chevronRight' /></Link></header>
			{apps.stale && <p className='dashboard-reading-status'>Saved service health · waiting for a new check</p>}
			{apps.loading ? <div className='status-skeleton' aria-label='Preparing app health' /> : apps.error ? <div className='widget-state is-error'>Application health is temporarily unavailable.</div> : appStatusItems.length ?
				<ul className='app-status-list'>{appStatusItems.slice(0, widgetSize('app-status') === 'compact' ? 4 : 7).map(app => {
					const label = !app.monitoringEnabled ? 'Shortcut' : { Healthy: 'Healthy', Offline: 'Offline', Degraded: 'Degraded', Unknown: 'Unknown', NotConfigured: 'No probe' }[app.healthStatus]
					const state = !app.monitoringEnabled ? 'disabled' : { Healthy: 'ready', Offline: 'offline', Degraded: 'degraded', Unknown: 'disabled', NotConfigured: 'disabled' }[app.healthStatus]
					return <li key={app.id}><Link to={`/apps?app=${encodeURIComponent(app.id)}`}><BrandMark provider={app.id} name={app.name} iconUrl={app.iconUrl} size='small' /><strong>{app.name}</strong><span><i className={`status-led is-${state}`} aria-hidden='true' />{label}</span></Link></li>
				})}</ul> : <p className='widget-empty'>Pin an app in the catalog to see it here.</p>}
		</section>,
		games: <WidgetShell id='games' provider='Games Database' providerId='games-database' link='/games' state={games} size={widgetSize('games')}>{games.data?.length ? <HorizontalScroller label='Dashboard games'><div className='dashboard-carousel dashboard-carousel--games'>{games.data.map((game) => <article key={game.id} className='dashboard-game-card'><div className='dashboard-game-card__art'><FallbackImage src={game.cover} alt={`${game.name} cover`} fallbackLabel={game.name} width={240} height={360} /></div><div className='dashboard-game-card__meta'><strong title={game.name}>{game.name}</strong><span>{game.platformName ?? 'Platform not set'}</span></div></article>)}</div></HorizontalScroller> : <p className='widget-empty'>{preferences.gameStatusIds.length ? 'No games match the selected statuses.' : <Link to='/settings/dashboard'>Choose game statuses</Link>}</p>}</WidgetShell>,
		today: <WidgetShell id='today' title='Tasks' accessibleLabel="Today's tasks" provider='DoIt' providerId='doit' link='/today' state={today} size={widgetSize('today')}>
			{todayError && <p className='dashboard-reading-status' role='alert'>{todayError}</p>}
			{today.data && <><p className='dashboard-progress'><strong>{today.data.progress.done}/{today.data.progress.total}</strong><span>completed today</span></p>
				{today.data.tasks.length ? <div className='dashboard-task-list'>{[...today.data.tasks].sort((a, b) => Number(normalize(b.occurrenceStatus) === 'pending') - Number(normalize(a.occurrenceStatus) === 'pending') || Number(normalize(b.state) === 'overdue') - Number(normalize(a.state) === 'overdue')).slice(0, widgetSize('today') === 'compact' ? 3 : 5).map(task => <TodayTaskActionRow key={task.occurrenceId} compact task={task} displayTimeZone={preferences.timezone} pending={pendingToday.has(task.occurrenceId)} readOnly={today.stale} onAction={updateToday} />)}</div> : <p className='widget-empty'>Nothing scheduled for today.</p>}</>}
		</WidgetShell>,
		calendar: <WidgetShell id='calendar' title='Upcoming events' provider='DoIt' providerId='doit' link='/calendar' state={calendar} size={widgetSize('calendar')}>{calendar.data?.length ? <div className='dashboard-calendar-list'>{calendar.data.map((event) => <article key={event.id}><time>{calendarEventTime(event, preferences.timezone)}</time><strong>{event.title}</strong>{event.zoneName && <span>{event.zoneName}</span>}</article>)}</div> : <p className='widget-empty'>No upcoming events in the next 31 days.</p>}</WidgetShell>,
		jellywatch: <WidgetShell id='jellywatch' title='Next 7 days' provider='Jellywatch' providerId='jellywatch' link='/media' state={media} size={widgetSize('jellywatch')}>{media.data?.length ? <HorizontalScroller label='Upcoming Jellywatch episodes'><div className='dashboard-carousel dashboard-carousel--media'>{media.data.map((item) => <article key={`${item.mediaItemId}-${item.seasonNumber}-${item.episodeNumber}`}><FallbackImage src={item.posterUrl} alt={`${item.seriesTitle} poster`} fallbackLabel={item.seriesTitle} /><strong>{item.seriesTitle}</strong><span>S{item.seasonNumber} E{item.episodeNumber}</span><time>{formatUpcomingDate(item, preferences.timezone)}</time></article>)}</div></HorizontalScroller> : <p className='widget-empty'>Nothing is scheduled in the provider's 7-day window.</p>}</WidgetShell>,
		jellyfin: <WidgetShell id='jellyfin' title={jellyfin.data?.continueWatching.length ? 'Continue Watching' : 'Next Up'} provider='Jellyfin' providerUrl={jellyfin.data?.openUrl} link='/jellyfin' state={jellyfin} size={widgetSize('jellyfin')}>{jellyfinItems.length ? <HorizontalScroller label='Jellyfin dashboard media'><div className='dashboard-carousel dashboard-carousel--jellyfin'>{jellyfinItems.map((item) => { const url = safeExternalUrl(item.openUrl); const card = <><FallbackImage src={item.imageUrl} alt={`${item.name} artwork`} fallbackLabel={item.seriesName ?? item.name} /><strong>{item.seriesName ?? item.name}</strong><span>{item.name}</span></>; return url ? <a key={item.id} href={url} target='_blank' rel='noopener noreferrer'>{card}</a> : <article key={item.id}>{card}</article> })}</div></HorizontalScroller> : <p className='widget-empty'>No Continue Watching or Next Up items.</p>}</WidgetShell>,
		warcraft: <WidgetShell id='warcraft' title='Weekly progress' provider='Warcraft Archive' providerId='warcraft-archive' link='/warcraft' state={warcraft} size={orderedWidgets.find((widget) => widget.id === 'warcraft')?.size ?? 'medium'}>{warcraft.data && <><div className='warcraft-dashboard-summary'><strong>{warcraft.data.summary.finished}<span>complete</span></strong><strong>{warcraft.data.summary.remaining}<span>remaining</span></strong><b>{warcraft.data.summary.completionPercent}%</b></div><div className='warcraft-dashboard-list'>{warcraft.data.items.filter((item) => canonicalWarcraftStatus(item.status) !== 'finished').slice(0, 4).map((item) => <div key={item.id}><span>{statusLabel(item.status)}</span><strong>{item.contentName}</strong><small>{item.characterName} · {item.difficulty}</small>{warcraftNextStatuses(item).length > 0 && <label><span className='sr-only'>Next status for {item.contentName}</span><select value='' disabled={pendingWarcraft.has(item.id)} onChange={(event) => { if (event.target.value) void updateWarcraft(item, event.target.value) }}><option value=''>{pendingWarcraft.has(item.id) ? 'Saving…' : 'Quick status…'}</option>{warcraftNextStatuses(item).map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}</select></label>}{warcraftErrors[String(item.id)] && <em role='alert'>{warcraftErrors[String(item.id)]}</em>}</div>)}</div></>}</WidgetShell>,
		mealagenda: <WidgetShell id='mealagenda' title='Meals today' provider='MealAgenda' providerId='mealagenda' state={mealagenda} size={widgetSize('mealagenda')}>
			{mealagenda.data?.meals && (mealagenda.data.meals.length ? <ul className='dashboard-meals'>{mealagenda.data.meals.map(meal => <li key={meal.id} className={meal.done ? 'is-done' : undefined}>
				<time>{meal.time ?? (meal.type === 'prep' ? 'Prep' : '—')}</time><strong>{meal.title}</strong><span>{meal.done ? 'Done' : `${decimal(meal.servings)} ${meal.servings === 1 ? 'serving' : 'servings'}`}</span></li>)}</ul> : <p className='widget-empty'>No meals planned for today.</p>)}
			{!!mealagenda.data?.toBuy && <p className='dashboard-meals__shopping'>{mealagenda.data.toBuy} {mealagenda.data.toBuy === 1 ? 'item' : 'items'} left to buy</p>}
		</WidgetShell>,
		trailquest: <WidgetShell id='trailquest' title='Steps today' provider='TrailQuest' providerId='trailquest' state={trailquest} size={widgetSize('trailquest')}>
			{trailquest.data?.steps && <><p className='dashboard-progress'><strong>{trailquest.data.steps.today.toLocaleString()}</strong><span>of {trailquest.data.steps.goal.toLocaleString()} steps · {decimal(trailquest.data.steps.distanceKm)} km</span></p>
				<progress className='dashboard-trail-bar' aria-label='Daily step goal' max={trailquest.data.steps.goal} value={Math.min(trailquest.data.steps.today, trailquest.data.steps.goal)} /></>}
			{trailquest.data && (trailquest.data.journey ? <div className='dashboard-trail'><strong>{trailquest.data.journey.name}</strong>
				<span>{decimal(trailquest.data.journey.distanceKm)} of {decimal(trailquest.data.journey.totalKm)} km · {Math.floor(trailquest.data.journey.progressPercent)}%</span>
				{trailquest.data.journey.nextCheckpoint && <span>Next: {trailquest.data.journey.nextCheckpoint} in {decimal(trailquest.data.journey.nextCheckpointRemainingKm)} km</span>}</div> : <p className='widget-empty'>No adventure in progress.</p>)}
		</WidgetShell>,
		pokemon: <WidgetShell id='pokemon' provider='Beast Vault' providerId='beast-vault' link='/pokemon' state={pokemon} size={widgetSize('pokemon')}>{preferences.pokemonDashboardMode === 'tag' && !preferences.pokemonDashboardTagId ? <p className='widget-empty'>Choose a Pokémon tag in Dashboard Settings.</p> : pokemon.data?.length ? <HorizontalScroller label='Dashboard Pokémon'><div className='dashboard-carousel dashboard-carousel--pokemon'>{pokemon.data.map((item) => <Link to='/pokemon' key={item.id}><FallbackImage src={item.spriteUrl} fallbackSrc={item.fallbackSpriteUrl} alt={item.nickname ?? item.speciesName} fallbackLabel={item.speciesName} /><strong>{item.nickname ?? item.speciesName}</strong><span>Lv. {item.level}</span></Link>)}</div></HorizontalScroller> : <p className='widget-empty'>No Pokémon match this dashboard view.</p>}</WidgetShell>,
		workflows: <WidgetShell id='workflows' title='Delivery status' provider='GitHub Actions' link='/workflows' state={workflows} size={orderedWidgets.find((widget) => widget.id === 'workflows')?.size ?? 'medium'}>{workflowSummary.length ? <div className='workflow-dashboard-list'>{workflowSummary.map((run: WorkflowRun) => { const status = workflowState(run); return <div key={run.repository} aria-label={`${run.repository}: ${status.replaceAll('_', ' ')}`}><i className={`is-${status}`} aria-hidden='true' /><strong>{run.repository}</strong><span>{status.replaceAll('_', ' ')}{workflowDuration(run) ? ` · ${workflowDuration(run)}` : ''}</span></div> })}</div> : <p className='widget-empty'>No failures or running workflows. No successful run is cached yet.</p>}</WidgetShell>,
	}

	if (!ready) return <div className='dashboard-page page-stack'><div className='preference-loading' role='status'>Loading dashboard preferences…</div></div>
	const renderWidgets = (widgets: DashboardWidgetPreference[]) => widgets.map(widget => <DashboardWidgetSlot key={widget.id} widget={widget}>{content[widget.id]}</DashboardWidgetSlot>)
	return <div className='dashboard-page page-stack'>
		<header className='dashboard-masthead'>
			<div><p className='dashboard-masthead__date'>{dateLabel}</p><h1>Home</h1><p>{lastUpdated ? <>Latest saved reading <time dateTime={lastUpdated.toISOString()}>{new Intl.DateTimeFormat(undefined, { timeZone: preferences.timezone, hour: 'numeric', minute: '2-digit' }).format(lastUpdated)}</time></> : orderedWidgets.length ? 'Waiting for the first saved readings.' : 'No widgets selected.'}</p></div>
			<div className='dashboard-masthead__actions'>
				<Link className='button-secondary' to='/settings/dashboard'><Icon name='settings' />Layout</Link>
				<button className='icon-button-with-label' type='button' disabled={readings.refreshing} onClick={() => void readings.refresh()}><Icon name='refresh' />{readings.refreshing ? 'Refresh queued' : 'Refresh'}</button>
			</div>
		</header>
		{readings.error && <p className='error-banner' role='status'>{readings.error}</p>}
		<div className={`dashboard-columns${services.some(widget => widget.size === 'wide') ? ' dashboard-columns--wide-services' : ''}`}>
			<div className='dashboard-primary'>
				{daily.length > 0 && <section className='dashboard-section' aria-labelledby='dashboard-daily'><h2 id='dashboard-daily'>{dashboardSections[0].title}</h2><div className='dashboard-operational-grid'>{renderWidgets(daily)}</div></section>}
				{library.length > 0 && <section className='dashboard-section' aria-labelledby='dashboard-library'><h2 id='dashboard-library'>{dashboardSections[1].title}</h2><div className='dashboard-operational-grid'>{renderWidgets(library)}</div></section>}
				{!daily.length && !library.length && <section className='empty-panel'><h2>Your daily brief</h2><p>{setupRows.length ? 'Some widgets need setup before they can show your data.' : 'Choose what you want to see when you open Household.'}</p><Link to='/settings/dashboard'>Customize Home</Link></section>}
			</div>
			<aside className='dashboard-secondary' aria-label='Services and setup'>
				{services.length > 0 && <section className='dashboard-section' aria-labelledby='dashboard-services'><h2 id='dashboard-services'>{dashboardSections[2].title}</h2>{renderWidgets(services)}</section>}
				{setupRows.length > 0 && <section className='dashboard-setup' aria-labelledby='dashboard-setup-title'>
					<header><Icon name='settings' /><h2 id='dashboard-setup-title'>Setup</h2><span>{setupRows.length}</span></header>
					<ul>{setupRows.map(row => <li key={row.label}><Link to={row.to}><strong>{row.label}</strong><span>{row.reason}</span><Icon name='chevronRight' /></Link></li>)}</ul>
				</section>}
				<details className='dashboard-request'><summary><Icon name='requests' />Find a movie or TV show<Icon name='arrowDown' /></summary>
					<form className='dashboard-media-search' role='search' aria-label='Quick media request search' onSubmit={submitMediaRequestSearch}>
						<label htmlFor='dashboard-media-request-query' className='sr-only'>Find a movie or TV show</label>
						<span className='dashboard-media-search__field'><Icon name='search' /><input id='dashboard-media-request-query' name='mediaRequestQuery' type='search' value={mediaRequestQuery} maxLength={256} autoComplete='off' placeholder='Movie or series title' onChange={(event) => setMediaRequestQuery(event.target.value)} /></span>
						<button className='button-primary' type='submit' disabled={!mediaRequestQuery.trim()}>Search requests</button>
					</form>
				</details>
			</aside>
		</div>
	</div>
}
