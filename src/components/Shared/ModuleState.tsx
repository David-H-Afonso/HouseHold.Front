import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from './Icons'
import './ModuleState.scss'

interface ModuleStateProps {
	kind: 'loading' | 'empty' | 'error'
	title: string
	children: ReactNode
	action?: { to: string; label: string }
}

export const ModuleState = ({ kind, title, children, action }: ModuleStateProps) => (
	<section className={`module-state module-state--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
		<div className='module-state__mark' aria-hidden='true'>
			{kind === 'loading' ? <span className='module-state__spinner' /> : <Icon name={kind === 'empty' ? 'inbox' : 'alert'} />}
		</div>
		<div>
			<h2>{title}</h2>
			<p>{children}</p>
			{(action || kind === 'error') && <Link to={action?.to ?? '/settings/integrations'}>{action?.label ?? 'Check integration settings'}<Icon name='chevronRight' /></Link>}
		</div>
	</section>
)
