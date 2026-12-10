export interface WorkspaceLink {
	to: string
	label: string
	icon: string
	end?: boolean
}

interface WorkspaceArea extends WorkspaceLink {
	id: 'home' | 'agenda' | 'library' | 'tracking' | 'services'
	links: WorkspaceLink[]
}

export const workspaces: WorkspaceArea[] = [
	{ id: 'home', label: 'Home', to: '/dashboard', icon: 'home', links: [] },
	{ id: 'agenda', label: 'Agenda', to: '/today', icon: 'calendar', links: [
		{ to: '/today', label: 'Today', icon: 'today' },
		{ to: '/calendar', label: 'Calendar', icon: 'calendar' },
	] },
	{ id: 'library', label: 'Library', to: '/games', icon: 'media', links: [
		{ to: '/games', label: 'Games', icon: 'games' },
		{ to: '/jellyfin', label: 'Resume', icon: 'jellyfin' },
		{ to: '/media', label: 'Watchlist', icon: 'media', end: true },
		{ to: '/media/requests', label: 'Requests', icon: 'requests' },
		{ to: '/pokemon', label: 'Pokémon', icon: 'pokemon' },
		{ to: '/warcraft', label: 'Warcraft', icon: 'warcraft' },
	] },
	{ id: 'tracking', label: 'Seguimiento', to: '/seguimiento', icon: 'tracking', links: [
		{ to: '/seguimiento', label: 'Seguimiento', icon: 'tracking' },
		{ to: '/noticias', label: 'Noticias', icon: 'news' },
	] },
	{ id: 'services', label: 'Services', to: '/apps', icon: 'apps', links: [
		{ to: '/apps', label: 'Apps', icon: 'apps' },
		{ to: '/workflows', label: 'Workflows', icon: 'workflows' },
		{ to: '/settings', label: 'Settings', icon: 'settings' },
	] },
]

export const workspaceGroups = workspaces.map(area => ({
	label: area.label,
	links: area.links.length ? area.links : [{ to: area.to, label: area.label, icon: area.icon }],
}))

export const workspaceLocation = (pathname: string) => workspaces.find(area =>
	area.to === pathname || area.links.some(link => pathname === link.to || !link.end && pathname.startsWith(`${link.to}/`))
	|| pathname === '/playground' && area.id === 'services') ?? workspaces[0]
