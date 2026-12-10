import { useState } from 'react'
import { Icon } from './Icons'
import { isNewsDocument, isStandalone, promptInstall } from '@/utils/installApp'

export const InstallAppButton = () => {
	const [installed, setInstalled] = useState(isStandalone)
	const [showHelp, setShowHelp] = useState(false)

	if (installed) return null

	const install = async () => {
		const choice = isNewsDocument() ? 'manual' : await promptInstall()
		setInstalled(choice === 'accepted')
		setShowHelp(choice === 'manual')
	}

	return <section className='settings-section' aria-labelledby='install-household-title'>
		<div>
			<h3 id='install-household-title'>Instalar Household</h3>
			<p>Ábrelo desde la pantalla de inicio, como una aplicación.</p>
		</div>
		<div>
			<button className='button-primary' type='button' onClick={() => void install()} aria-expanded={showHelp} aria-controls='install-household-help'>
				<Icon name='download' /> Instalar aplicación
			</button>
			<p id='install-household-help' hidden={!showHelp}>En el menú del navegador, elige «Instalar aplicación» o «Añadir a la pantalla de inicio». <a href='/dashboard'>Abrir Household</a>.</p>
		</div>
	</section>
}
