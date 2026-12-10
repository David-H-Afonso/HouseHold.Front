type InstallPrompt = Event & {
	prompt: () => Promise<unknown>
	userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let installPrompt: InstallPrompt | null = null

export function registerInstallPrompt() {
	window.addEventListener('beforeinstallprompt', (event) => {
		if (!('prompt' in event)) return
		event.preventDefault()
		installPrompt = event as InstallPrompt
	})
	window.addEventListener('appinstalled', () => { installPrompt = null })
}

export function isStandalone() {
	return window.matchMedia('(display-mode: standalone)').matches ||
		(navigator as Navigator & { standalone?: boolean }).standalone === true
}

export function isNewsDocument() {
	return document.querySelector('link[rel="manifest"]')?.getAttribute('href') === '/noticias/manifest.webmanifest'
}

export async function promptInstall() {
	const event = installPrompt
	if (!event) return 'manual'
	installPrompt = null
	try {
		await event.prompt()
		return (await event.userChoice).outcome
	} catch { return 'manual' }
}

export async function promptNewsInstall() {
	return isNewsDocument() ? promptInstall() : 'manual'
}
