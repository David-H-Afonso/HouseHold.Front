import { useEffect, useMemo, useState } from 'react'
import { AppCategoryTabs, AppLauncherCard } from '@/components/Apps'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon, ModuleHeader, ModuleState, SearchBar } from '@/components/Shared'
import type { AppLauncherCategory, AppLauncherItem } from '@/models/api/Apps'
import { appCatalogService } from '@/services/AppCatalogService'
import { useAppSelector } from '@/store/hooks'
import { selectIsAdmin } from '@/store/features/auth/selector'
import './AppsPage.scss'

const hasServiceIssue = (app: AppLauncherItem) => app.monitoringEnabled && ['Degraded', 'Offline'].includes(app.healthStatus)

export const AppsPage = () => {
	const isAdmin = useAppSelector(selectIsAdmin)
	const [params, setParams] = useSearchParams()
	const selectedApp = params.get('app')
	const [apps, setApps] = useState<AppLauncherItem[]>([])
	const [categories, setCategories] = useState<AppLauncherCategory[]>([])
	const [activeCategory, setActiveCategory] = useState('All')
	const [search, setSearch] = useState('')
	const [onlyIssues, setOnlyIssues] = useState(false)
	const [loading, setLoading] = useState(true)
	const [error, setError] = useState<string | null>(null)

	useEffect(() => {
		let mounted = true
		appCatalogService.list()
			.then((appItems) => {
				if (!mounted) return
				setApps(appItems)
				setCategories([...appItems.reduce((result, app) => result.set(app.category, (result.get(app.category) ?? 0) + 1), new Map<string, number>())]
					.map(([name, count]) => ({ name, count }))
					.sort((left, right) => left.name.localeCompare(right.name)))
			})
			.catch(() => {
				if (mounted) setError('Applications could not be loaded. Try again.')
			})
			.finally(() => {
				if (mounted) setLoading(false)
			})

		return () => {
			mounted = false
		}
	}, [])

	const visibleApps = useMemo(() => {
		const term = search.trim().toLowerCase()
		return apps.filter((app) => {
			const matchesCategory =
				activeCategory === 'All' ||
				(activeCategory === 'Favorites' && app.favorite) ||
				app.category === activeCategory
			const matchesSearch =
				!term ||
				app.name.toLowerCase().includes(term) ||
				app.category.toLowerCase().includes(term) ||
				(app.description?.toLowerCase().includes(term) ?? false)

			return matchesCategory && matchesSearch && (!selectedApp || app.id === selectedApp) && (!onlyIssues || hasServiceIssue(app))
		})
	}, [activeCategory, apps, onlyIssues, search, selectedApp])
	const clearFilters = () => { setSearch(''); setActiveCategory('All'); setOnlyIssues(false); setParams({}) }
	const healthy = apps.filter(app => app.monitoringEnabled && app.healthStatus === 'Healthy').length
	const issues = apps.filter(hasServiceIssue).length
	const unchecked = apps.filter(app => app.monitoringEnabled && ['Unknown', 'NotConfigured'].includes(app.healthStatus)).length

	const toggleFavorite = async (app: AppLauncherItem) => {
		const previous = app.favorite
		const nextFavorite = !app.favorite
		setApps((current) =>
			current.map((item) => (item.id === app.id ? { ...item, favorite: nextFavorite } : item))
		)

		try {
			const updated = await appCatalogService.setFavorite(app.id, nextFavorite)
			setApps((current) => current.map((item) => (item.id === updated.id ? updated : item)))
		} catch {
			setApps(current => current.map(item => item.id === app.id ? { ...item, favorite: previous } : item))
			setError('Favorite update failed. Try again.')
		}
	}

	return (
		<div className='page-stack apps-catalog'>
			<ModuleHeader title='Apps' description='Open your services and check whether their web and API are reachable.' actions={isAdmin ? <Link className='button-secondary' to='/settings/apps'><Icon name='settings' />Manage catalog</Link> : undefined} />
			{!loading && apps.length > 0 && <section className='apps-health' aria-label='Service health summary'>
				<div><span>Healthy</span><strong>{healthy}</strong></div>
				<button type='button' aria-pressed={onlyIssues} onClick={() => { const next = !onlyIssues; clearFilters(); setOnlyIssues(next) }}><span>Service issues</span><strong>{issues}</strong><Icon name='chevronRight' /></button>
				<div><span>Unknown or unmonitored</span><strong>{unchecked + apps.filter(app => !app.monitoringEnabled).length}</strong></div>
			</section>}

			<section className='apps-toolbar'>
				<div className='apps-toolbar__top'><SearchBar value={search} placeholder='Search apps' onChange={value => { setSearch(value); if (selectedApp) setParams({}) }} />{!loading && <span>{visibleApps.length} {visibleApps.length === 1 ? 'app' : 'apps'}</span>}{(selectedApp || onlyIssues) && <button className='button-secondary' type='button' onClick={clearFilters}>Show all apps</button>}</div>
				<AppCategoryTabs categories={categories} value={activeCategory} onChange={category => { setActiveCategory(category); if (selectedApp) setParams({}) }} />
			</section>

			{loading && <ModuleState kind='loading' title='Loading applications'>Reading your catalog.</ModuleState>}
			{error && <p className='error-banner' role='alert'>{error}</p>}
			{!loading && !error && apps.length === 0 && (
				<section className='empty-panel'>
					<h2>No apps are visible</h2>
					<p>An administrator can enable catalog entries in Settings → Apps & providers.</p>
				</section>
			)}
			{!loading && apps.length > 0 && visibleApps.length === 0 && (
				<section className='empty-panel'>
					<h2>No matching apps</h2>
					<p>Try another category or search term.</p>
					<button className='button-secondary apps-toolbar__clear' type='button' onClick={clearFilters}>Clear filters</button>
				</section>
			)}

			<div className='apps-grid'>
				{visibleApps.map((app) => (
					<AppLauncherCard key={app.id} app={app} isAdmin={isAdmin} onToggleFavorite={toggleFavorite} />
				))}
			</div>
		</div>
	)
}
