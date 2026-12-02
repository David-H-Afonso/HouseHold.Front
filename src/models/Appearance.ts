export const systemThemes = [
	{ id: 'system', name: 'System' },
	{ id: 'light', name: 'Light' },
	{ id: 'dark', name: 'Dark' },
] as const

export const themePalettes = [
	{ id: 'gallery', name: 'Gallery' },
	{ id: 'steam', name: 'Steam' },
	{ id: 'wolverine-classic', name: 'Wolverine Classic' },
	{ id: 'wolverine-modern', name: 'Wolverine Modern' },
	{ id: 'gta-vice-city', name: 'GTA Vice City' },
	{ id: 'gta-iv', name: 'GTA IV' },
	{ id: 'gta-v', name: 'GTA V' },
	{ id: 'gta-vi', name: 'GTA VI' },
	{ id: 'nintendo', name: 'Nintendo' },
	{ id: 'playstation', name: 'PlayStation' },
	{ id: 'xbox', name: 'Xbox' },
] as const

export type ThemePalette = (typeof themePalettes)[number]['id']
export type AppearanceTheme = (typeof systemThemes)[number]['id'] | ThemePalette

export const isThemePalette = (value: string | null): value is ThemePalette => themePalettes.some((theme) => theme.id === value)

const paletteKey = (userId: string) => `household:palette:${userId}`

export function readThemePalette(userId: string): ThemePalette | null {
	try {
		const palette = localStorage.getItem(paletteKey(userId))
		return isThemePalette(palette) ? palette : null
	} catch { return null }
}

export function writeThemePalette(userId: string, palette: ThemePalette | null) {
	try {
		if (palette) localStorage.setItem(paletteKey(userId), palette)
		else localStorage.removeItem(paletteKey(userId))
	} catch { /* The selected palette still works in this session. */ }
}
