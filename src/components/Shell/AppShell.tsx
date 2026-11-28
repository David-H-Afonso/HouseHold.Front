import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { ShoppationLink, SidebarNav } from './SidebarNav'
import { BrandMark, Icon } from '@/components/Shared'
import { useModalFocus } from '@/hooks/useModalFocus'
import { useAppSelector } from '@/store/hooks'
import { selectIsAdmin } from '@/store/features/auth/selector'
import { workspaceLocation, workspaces } from './workspaceNavigation'
import { useSignOut } from './useSignOut'
import { useUserPreferences } from '@/contexts/useUserPreferences'

interface AppShellProps {
	children: ReactNode
}

export const AppShell = ({ children }: AppShellProps) => {
	const [navigationOpen, setNavigationOpen] = useState(false)
	const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 820px)').matches)
	const triggerRef = useRef<HTMLButtonElement>(null)
	const contextNavRef = useRef<HTMLElement>(null)
	const navigationRef = useModalFocus(navigationOpen, () => setNavigationOpen(false))
	const location = useLocation()
	const current = workspaceLocation(location.pathname)
	const isAdmin = useAppSelector(selectIsAdmin)
	const { preferences } = useUserPreferences()
	const signOut = useSignOut()
	const local = ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname)

	useEffect(() => {
		setNavigationOpen(false)
		if (!window.location.hash) window.scrollTo(0, 0)
	}, [location.pathname])
	useEffect(() => {
		const query = window.matchMedia('(max-width: 820px)')
		const resize = (event: MediaQueryListEvent) => {
			setCompact(event.matches)
			if (!event.matches) setNavigationOpen(false)
		}
		query.addEventListener('change', resize)
		return () => query.removeEventListener('change', resize)
	}, [])
	useEffect(() => {
		const nav = contextNavRef.current
		const selected = nav?.querySelector('[aria-current="page"]')
		if (!nav || !selected || nav.scrollWidth <= nav.clientWidth) return
		const left = selected.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft
		nav.scrollLeft = left - (nav.clientWidth - selected.clientWidth) / 2
	}, [compact, location.pathname])
	const closeNavigation = () => { setNavigationOpen(false); triggerRef.current?.focus() }
	const mainNav = (name: string, label: string) => <nav className={name} aria-label={label}>{workspaces.map(area =>
		<Link key={area.id} to={area.to} aria-current={current.id === area.id ? (location.pathname === area.to ? 'page' : 'location') : undefined}>
			<Icon name={area.icon} /><span>{area.label}</span>
		</Link>)}</nav>

	return (
		<div className='app-shell app-shell--workspaces'>
			<a className='skip-link' href='#main-content'>Skip to main content</a>
			{navigationOpen && <div className='sidebar-nav__backdrop' aria-hidden='true' onClick={closeNavigation} />}
			{compact && <SidebarNav ref={navigationRef} open={navigationOpen} compact={compact} onClose={closeNavigation} />}
			<div className='app-shell__workspace' inert={navigationOpen}>
				<header className='workspace-chrome'>
					<div className='workspace-header'>
						<Link to='/dashboard' className='workspace-brand'><BrandMark provider='household' /><strong>Household</strong></Link>
						{!compact && mainNav('workspace-primary', 'Workspaces')}
						<div className='workspace-header__controls'>
							{local && <span className='workspace-local'>Local</span>}
							<Link to='/settings/profile' className='workspace-header__profile' aria-label='Profile settings'><Icon name='account' /><span>Account</span></Link>
							{!compact && <button className='workspace-header__profile workspace-signout' type='button' title='Sign out' aria-label='Sign out' onClick={() => void signOut()}><Icon name='logout' /></button>}
							{compact && <button ref={triggerRef} className='workspace-header__menu' type='button' aria-label='Open navigation' aria-controls='primary-navigation' aria-expanded={navigationOpen} onClick={() => setNavigationOpen(true)}><Icon name='menu' /></button>}
						</div>
					</div>
					{current.links.length > 1 && <nav ref={contextNavRef} className='workspace-context' aria-label={`${current.label} sections`}>
						{current.links.map(link => <NavLink key={link.to} to={link.to} end={link.end}><Icon name={link.icon} />{link.label}</NavLink>)}
						{!compact && import.meta.env.DEV && isAdmin && current.id === 'services' && <NavLink to='/playground'><Icon name='terminal' />API playground</NavLink>}
						{!compact && current.id === 'services' && preferences.showShoppation && <ShoppationLink />}
					</nav>}
				</header>
				<main id='main-content' className='app-shell__main' tabIndex={-1}>{children}</main>
				{compact && mainNav('workspace-mobile', 'Mobile workspaces')}
			</div>
		</div>
	)
}
