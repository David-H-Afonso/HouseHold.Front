import { forwardRef, useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useAppSelector } from '@/store/hooks'
import { selectCurrentUser, selectIsAdmin } from '@/store/features/auth/selector'
import { BrandMark, Icon } from '@/components/Shared'
import { useUserPreferences } from '@/contexts/useUserPreferences'
import { workspaceGroups } from './workspaceNavigation'
import { useSignOut } from './useSignOut'

const SHOPPATION_URL = 'https://shoppation.com/?bungie=connected'
const SHOPPATION_TIME_ZONE = 'Europe/Madrid'

const secondsUntilShoppationReset = () => {
	const parts = new Intl.DateTimeFormat('en-GB', {
		timeZone: SHOPPATION_TIME_ZONE,
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hourCycle: 'h23',
	}).formatToParts(new Date())
	const values = Object.fromEntries(parts.filter(({ type }) => type !== 'literal').map(({ type, value }) => [type, Number(value)]))
	const currentSeconds = values.hour * 3600 + values.minute * 60 + values.second
	const resetSeconds = 19 * 3600
	const remaining = resetSeconds - currentSeconds
	return remaining > 0 ? remaining : remaining + 24 * 3600
}

const formatCountdown = (totalSeconds: number) => {
	const hours = Math.floor(totalSeconds / 3600)
	const minutes = Math.floor((totalSeconds % 3600) / 60)
	const seconds = totalSeconds % 60
	return `${hours}h ${minutes}m ${seconds}s`
}

export const ShoppationLink = ({ className }: { className?: string }) => {
	const [countdown, setCountdown] = useState(secondsUntilShoppationReset)
	useEffect(() => {
		const interval = window.setInterval(() => setCountdown(secondsUntilShoppationReset()), 1000)
		return () => window.clearInterval(interval)
	}, [])
	return <a className={className} href={SHOPPATION_URL} target='_blank' rel='noopener noreferrer'>
		<Icon name='apps' /><span className='sidebar-nav__external-copy'><span>Shoppation</span><small>Reset in {formatCountdown(countdown)}</small></span><Icon name='external' />
	</a>
}

export const SidebarNav = forwardRef<HTMLElement, { open: boolean; compact: boolean; onClose: () => void }>(({ open, compact, onClose }, ref) => {
	const user = useAppSelector(selectCurrentUser)
	const isAdmin = useAppSelector(selectIsAdmin)
	const signOut = useSignOut()
	const location = useLocation()
	const { preferences } = useUserPreferences()
	const accountName = user?.userName ?? user?.email ?? 'Account'
	const inSettings = location.pathname.startsWith('/settings/')

	return (
		<aside ref={ref} id='primary-navigation' className={`sidebar-nav${open ? ' is-open' : ''}`} aria-label='Application navigation' aria-modal={open ? 'true' : undefined} role={open ? 'dialog' : undefined} tabIndex={open ? -1 : undefined} inert={compact && !open}>
			<div className='sidebar-nav__brand'>
				<Link to='/dashboard' className='sidebar-nav__wordmark' onClick={open ? onClose : undefined}>
					<BrandMark provider='household' /><span className='sidebar-nav__title'>Household</span>
				</Link>
				<button type='button' className='sidebar-nav__close' onClick={onClose} aria-label='Close navigation'><Icon name='close' /></button>
			</div>

			<nav className='sidebar-nav__section' aria-label='Main navigation'>
				{workspaceGroups.map(group => <section key={group.label} className='sidebar-nav__group' aria-label={group.label}>
					<h2>{group.label}</h2>
					{group.links.filter(link => link.to !== '/settings').map(link => <NavLink key={link.to} to={link.to} end={link.end} className='sidebar-nav__link' onClick={open ? onClose : undefined}>
						<Icon name={link.icon} /><span>{link.label}</span>
					</NavLink>)}
					{group.label === 'Services' && <>
						<Link to='/settings/integrations' className={`sidebar-nav__link${inSettings ? ' active' : ''}`} aria-current={inSettings ? 'location' : undefined} onClick={open ? onClose : undefined}><Icon name='settings' /><span>Settings</span></Link>
						{import.meta.env.DEV && isAdmin && <NavLink to='/playground' className='sidebar-nav__link' onClick={open ? onClose : undefined}><Icon name='terminal' /><span>API playground</span></NavLink>}
					</>}
				</section>)}
				{open && preferences.showShoppation && <ShoppationLink className='sidebar-nav__link sidebar-nav__external-link' />}
			</nav>

			<div className='sidebar-nav__user'>
				<Link to='/settings/profile' className='sidebar-nav__account' onClick={open ? onClose : undefined}>
					<span className='sidebar-nav__avatar' aria-hidden='true'>{accountName.slice(0, 1).toUpperCase()}</span>
					<span className='sidebar-nav__identity'><strong>{accountName}</strong><small className='sidebar-nav__role'>{isAdmin ? 'Administrator' : 'Account'}</small></span>
				</Link>
				<button type='button' onClick={signOut} aria-label='Sign out'><Icon name='logout' /></button>
			</div>
		</aside>
	)
})

SidebarNav.displayName = 'SidebarNav'
