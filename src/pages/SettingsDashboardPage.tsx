import { useEffect, useState, type CSSProperties } from 'react'
import { ModuleHeader, ModuleState } from '@/components/Shared'
import { useUserPreferences } from '@/contexts/useUserPreferences'
import { dashboardSections, dashboardWidgetCatalog, type DashboardWidgetId, type DashboardWidgetPreference, type DashboardWidgetSize } from '@/models/api/Preferences'
import type { GameStatusOption } from '@/models/api/Games'
import type { PokemonTagOption } from '@/models/api/Modules'
import { gamesService, moduleService } from '@/services'

export const SettingsDashboardPage = () => {
	const { preferences, updatePreferences, resetPreferences, ready, saving, persistence } = useUserPreferences()
	const [gameStatuses, setGameStatuses] = useState<GameStatusOption[]>([])
	const [pokemonTags, setPokemonTags] = useState<PokemonTagOption[]>([])
	const [gameOptions, setGameOptions] = useState<'loading' | 'ready' | 'failed'>('loading')
	const [tagOptions, setTagOptions] = useState<'loading' | 'ready' | 'failed'>('loading')
	const ordered = [...preferences.widgets].sort((left, right) => left.order - right.order)
	const selectedGameStatuses = preferences.gameStatusIds
	const needsTags = preferences.pokemonDashboardMode === 'tag'

	useEffect(() => {
		if (!ready) return
		const request = new AbortController()
		setGameOptions('loading')
		void gamesService.statuses(request.signal).then(statuses => {
			if (!request.signal.aborted) { setGameStatuses(statuses); setGameOptions('ready') }
		}).catch(() => { if (!request.signal.aborted) setGameOptions('failed') })
		return () => request.abort()
	}, [ready])

	useEffect(() => {
		if (!ready || !needsTags) return
		const request = new AbortController()
		setTagOptions('loading')
		void moduleService.pokemonTags(request.signal).then(tags => {
			if (!request.signal.aborted) { setPokemonTags(tags); setTagOptions('ready') }
		}).catch(() => { if (!request.signal.aborted) setTagOptions('failed') })
		return () => request.abort()
	}, [ready, needsTags])

	const toggleGameStatus = (statusId: number) => updatePreferences({
		gameStatusIds: selectedGameStatuses.includes(statusId)
			? selectedGameStatuses.filter((id) => id !== statusId)
			: [...selectedGameStatuses, statusId],
	})
	const moveGameStatus = (statusId: number, direction: -1 | 1) => {
		const index = selectedGameStatuses.indexOf(statusId)
		const targetIndex = index + direction
		if (index < 0 || targetIndex < 0 || targetIndex >= selectedGameStatuses.length) return
		const next = [...selectedGameStatuses]
		;[next[index], next[targetIndex]] = [next[targetIndex], next[index]]
		void updatePreferences({ gameStatusIds: next })
	}
	const updateWidget = (id: DashboardWidgetId, changes: Partial<{ visible: boolean; size: DashboardWidgetSize; order: number }>) => updatePreferences((current) => ({ ...current, widgets: current.widgets.map((widget) => widget.id === id ? { ...widget, ...changes } : widget) }))
	const swap = (source: DashboardWidgetPreference, target: DashboardWidgetPreference | undefined) => {
		if (!target || target.id === source.id) return
		void updatePreferences(current => ({ ...current, widgets: current.widgets.map(widget => {
			if (widget.id === source.id) return { ...widget, order: target.order }
			if (widget.id === target.id) return { ...widget, order: source.order }
			return widget
		}) }))
	}
	return (
		<div className='page-stack settings-page'>
			<ModuleHeader
				title='Dashboard settings'
				description='Choose which widgets appear on Home and arrange them within each section.'
				actions={<button className='button-secondary' type='button' onClick={resetPreferences} disabled={saving}>Reset layout</button>}
			/>
			{!ready ? <ModuleState kind='loading' title='Loading preferences'>Preparing your dashboard layout.</ModuleState> : dashboardSections.map(section => {
				const members = ordered.filter(widget => section.widgets.includes(widget.id))
				return <section className='widget-settings-group' aria-labelledby={`layout-${section.id}`} key={section.id}>
					<h2 id={`layout-${section.id}`}>{section.title}</h2>
					<div className='widget-settings-list'>{members.map((widget, index) => {
				const catalog = dashboardWidgetCatalog.find((item) => item.id === widget.id)!
				return <article key={widget.id} draggable onDragStart={event => event.dataTransfer.setData('text/plain', widget.id)} onDragOver={event => event.preventDefault()} onDrop={event => {
					event.preventDefault()
					swap(widget, members.find(item => item.id === event.dataTransfer.getData('text/plain')))
				}}>
					<label className='switch-field'><input type='checkbox' checked={widget.visible} onChange={(event) => updateWidget(widget.id, { visible: event.target.checked })} /><span aria-hidden='true' /><div><strong>{catalog.name}</strong><small>{catalog.description}</small></div></label>
					<label className='widget-size-field'><span>Size</span><select value={widget.size} onChange={(event) => updateWidget(widget.id, { size: event.target.value as DashboardWidgetSize })}>{catalog.allowedSizes.map((size) => <option key={size} value={size}>{size.charAt(0).toUpperCase() + size.slice(1)}</option>)}</select></label>
					<div className='widget-order-buttons'><button type='button' aria-label={`Move ${catalog.name} up`} disabled={index === 0} onClick={() => swap(widget, members[index - 1])}>↑</button><button type='button' aria-label={`Move ${catalog.name} down`} disabled={index === members.length - 1} onClick={() => swap(widget, members[index + 1])}>↓</button></div>
				</article>
					})}</div>
				</section>
			})}
			{ready && <section className='settings-section dashboard-content-settings'>
				<div><h3>Navigation shortcuts</h3><p>Show Shoppation under Services or in the mobile menu.</p></div>
				<label className='switch-field'><input type='checkbox' checked={preferences.showShoppation} onChange={(event) => void updatePreferences({ showShoppation: event.target.checked })} /><span aria-hidden='true' /><div><strong>Shoppation</strong><small>Open the connected Bungie shop and show the daily reset countdown.</small></div></label>
			</section>}
			{ready && <section className='settings-section dashboard-content-settings'>
				<div><h3>Games Widget</h3><p>Select the statuses to show and arrange their query/display priority. Leave all statuses clear to keep the widget intentionally empty.</p></div>
				{gameOptions === 'failed' ? <p className='muted'>Games Database statuses could not be loaded. Your selection is saved.</p> : gameOptions === 'loading' ? <p className='muted'>Loading Games Database statuses…</p> : gameStatuses.length === 0 ? <p className='muted'>No game statuses are available.</p> : <div className='dashboard-status-options'>
					{gameStatuses.map((status) => {
						const selectedIndex = selectedGameStatuses.indexOf(status.id)
						return <div key={status.id}>
							<label><input type='checkbox' checked={selectedIndex >= 0} onChange={() => void toggleGameStatus(status.id)} /><span style={{ '--status-color': status.color || '#64748b' } as CSSProperties} aria-hidden='true' /><strong>{status.name}</strong></label>
							{selectedIndex >= 0 && <div><button type='button' aria-label={`Move ${status.name} earlier`} disabled={selectedIndex === 0} onClick={() => moveGameStatus(status.id, -1)}>↑</button><button type='button' aria-label={`Move ${status.name} later`} disabled={selectedIndex === selectedGameStatuses.length - 1} onClick={() => moveGameStatus(status.id, 1)}>↓</button></div>}
						</div>
					})}
				</div>}
			</section>}
			{ready && <section className='settings-section dashboard-content-settings'>
				<div><h3>Pokémon Widget</h3><p>Choose favorites, a tag, or recent additions. Recent requires Beast Vault to return a stable added timestamp.</p></div>
				<label className='settings-field'><span>Dashboard mode</span><select value={preferences.pokemonDashboardMode} onChange={(event) => void updatePreferences({ pokemonDashboardMode: event.target.value as 'favorites' | 'recent' | 'tag' })}><option value='favorites'>Favorites</option><option value='recent'>Recent additions</option><option value='tag'>Selected tag</option></select></label>
				{needsTags && <label className='settings-field'><span>Tag</span><select disabled={tagOptions !== 'ready'} value={preferences.pokemonDashboardTagId ?? ''} onChange={(event) => void updatePreferences({ pokemonDashboardTagId: event.target.value ? Number(event.target.value) : null })}><option value=''>Choose a tag</option>{pokemonTags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name} ({tag.pokemonCount})</option>)}</select></label>}
				{needsTags && tagOptions === 'loading' && <p className='muted'>Loading Beast Vault tags…</p>}
				{needsTags && tagOptions === 'failed' && <p className='muted'>Beast Vault tags could not be loaded. Your selection is saved.</p>}
			</section>}
			<p className='settings-persistence' role='status'>{saving ? 'Saving preferences…' : `Saved to ${persistence === 'server' ? 'your Household account' : 'this device while server persistence is unavailable'}.`}</p>
		</div>
	)
}
