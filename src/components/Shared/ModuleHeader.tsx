import type { ReactNode } from 'react'

interface ModuleHeaderProps {
	title: ReactNode
	description?: string
	eyebrow?: ReactNode
	actions?: ReactNode
}

export const ModuleHeader = ({ title, description, eyebrow, actions }: ModuleHeaderProps) => {
	return (
		<header className='module-header'>
			<div>
				{eyebrow && <span className='module-header__eyebrow'>{eyebrow}</span>}
				<h1>{title}</h1>
				{description && <p>{description}</p>}
			</div>
			{actions && <div className='module-header__actions'>{actions}</div>}
		</header>
	)
}
