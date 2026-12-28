import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { HouseholdConnection } from '@/models/api/Integrations'
import { createDefaultPreferences } from '@/models/api/Preferences'
import { SettingsIntegrationsPage } from './SettingsIntegrationsPage'

const mocks = vi.hoisted(() => ({ connections: vi.fn(), testConnection: vi.fn(), disconnect: vi.fn(), authorizeConnection: vi.fn() }))
vi.mock('@/services', () => ({ integrationService: mocks }))
vi.mock('@/contexts/useUserPreferences', () => ({ useUserPreferences: () => ({ preferences: createDefaultPreferences() }) }))
vi.mock('@/store/hooks', () => ({ useAppSelector: () => null }))
vi.mock('@/features/tracking/components/KomgaConnectionPanel', () => ({ KomgaConnectionPanel: () => null }))

const connection = (provider: HouseholdConnection['provider'], displayName: string, changes: Partial<HouseholdConnection> = {}): HouseholdConnection => ({
	provider, displayName, configured: true, openUrl: `https://${provider}.example.test`, status: 'Connected', accountDisplayName: 'Alice',
	grantedScopes: ['profile.read'], persistentRefreshGrant: true, missingScopes: [], ...changes,
})
const card = async (name: string) => (await screen.findByRole('heading', { name })).closest('article') as HTMLElement
const open = () => render(<MemoryRouter><SettingsIntegrationsPage /></MemoryRouter>)

describe('SettingsIntegrationsPage', () => {
	beforeEach(() => { Object.values(mocks).forEach((mock) => mock.mockReset()) })

	it('offers to update access only where the application has new permissions', async () => {
		mocks.connections.mockResolvedValue([
			connection('doit', 'DoIt', { missingScopes: ['calendar.read'] }),
			connection('jellywatch', 'Jellywatch'),
		])
		open()
		const doit = await card('DoIt')
		expect(within(doit).getByText('New access available: View calendar events.')).toBeInTheDocument()
		expect(within(doit).getByRole('button', { name: 'Update access' })).toBeEnabled()
		expect(within(await card('Jellywatch')).queryByRole('button', { name: /Update access|Reconnect/ })).not.toBeInTheDocument()
	})

	it('checks every linked account and names the ones that fail', async () => {
		mocks.connections.mockResolvedValue([
			connection('doit', 'DoIt'), connection('jellywatch', 'Jellywatch'), connection('beast-vault', 'Beast Vault', { status: 'Disconnected' }),
		])
		mocks.testConnection.mockImplementation((provider: string) => provider === 'doit'
			? Promise.resolve(connection('doit', 'DoIt')) : Promise.reject(new Error('down')))
		open()
		await userEvent.click(await screen.findByRole('button', { name: 'Check all' }))
		expect(await screen.findByText('Needs attention: Jellywatch.')).toBeInTheDocument()
		expect(mocks.testConnection).toHaveBeenCalledTimes(2)
	})

	it('can forget a link when the application does not answer', async () => {
		mocks.connections.mockResolvedValue([connection('doit', 'DoIt')])
		mocks.disconnect.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(undefined)
		open()
		await userEvent.click(within(await card('DoIt')).getByRole('button', { name: 'Disconnect' }))
		const dialog = await screen.findByRole('dialog')
		expect(within(dialog).queryByRole('button', { name: 'Remove only from Household' })).not.toBeInTheDocument()
		await userEvent.click(within(dialog).getByRole('button', { name: 'Disconnect' }))
		await userEvent.click(await within(dialog).findByRole('button', { name: 'Remove only from Household' }))
		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
		expect(mocks.disconnect.mock.calls).toEqual([['doit', false], ['doit', true]])
		expect(within(await card('DoIt')).getByText('Not linked')).toBeInTheDocument()
	})
})
