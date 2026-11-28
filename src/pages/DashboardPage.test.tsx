import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProviderLinksContext } from '@/contexts/useProviderLinks'
import { createDefaultPreferences } from '@/models/api/Preferences'
import { DashboardPage } from './DashboardPage'

const LocationProbe = () => {
	const location = useLocation()
	return <output aria-label='Current route'>{location.pathname}{location.search}</output>
}

const mocks = vi.hoisted(() => ({
	usePreferences: vi.fn(),
	readings: vi.fn(),
	requestRefresh: vi.fn(),
}))

vi.mock('@/contexts/useUserPreferences', () => ({ useUserPreferences: mocks.usePreferences }))
vi.mock('@/services/DashboardService', () => ({ dashboardService: { readings: mocks.readings, requestRefresh: mocks.requestRefresh } }))
vi.mock('@/services', () => ({ moduleService: {} }))

describe('Dashboard navigation', () => {
	beforeEach(() => {
		const preferences = createDefaultPreferences()
		preferences.gameStatusIds = [1]
		mocks.usePreferences.mockReturnValue({ preferences, ready: true })
		mocks.readings.mockResolvedValue({ games: { state: 'ready', data: [] } })
		mocks.requestRefresh.mockResolvedValue(undefined)
	})

	it('keeps dashboard arrows as explicitly labelled same-tab router links', async () => {
		render(<MemoryRouter>
			<ProviderLinksContext.Provider value={{ links: { 'games-database': 'https://games.example.test' } }}>
				<DashboardPage />
			</ProviderLinksContext.Provider>
		</MemoryRouter>)

		const provider = screen.getByRole('link', { name: /Games Database.*opens in a new tab/ })
		expect(provider).toHaveAttribute('target', '_blank')

		const internal = screen.getByRole('link', { name: 'View Games Database in Household' })
		expect(internal).toHaveAttribute('href', '/games')
		expect(internal).not.toHaveAttribute('target')
		expect(screen.getByRole('region', { name: "Today's tasks" })).toBeInTheDocument()
		expect(screen.queryByRole('heading', { name: "Today's tasks" })).not.toBeInTheDocument()
		await waitFor(() => expect(mocks.readings).toHaveBeenCalledTimes(1))
	})

	it('submits a trimmed quick search to the native requests page in the same tab', async () => {
		const user = userEvent.setup()
		render(<MemoryRouter>
			<ProviderLinksContext.Provider value={{ links: {} }}>
				<DashboardPage />
				<LocationProbe />
			</ProviderLinksContext.Provider>
		</MemoryRouter>)

		await user.click(screen.getByText('Find a movie or TV show', { selector: 'summary' }))
		const input = screen.getByRole('searchbox', { name: 'Find a movie or TV show' })
		expect(input).toHaveAttribute('maxlength', '256')
		await user.type(input, '  Dune: Part Two  ')
		await user.click(screen.getByRole('button', { name: 'Search requests' }))

		expect(screen.getByLabelText('Current route')).toHaveTextContent('/media/requests?q=Dune%3A+Part+Two')
	})

	it('keeps saved data visible when a provider fails and queues refresh without clearing the cards', async () => {
		mocks.readings.mockResolvedValue({
			games: { state: 'stale', data: [{ id: 8, name: 'A saved game' }], lastSuccessAt: '2026-11-28T13:00:00Z' },
			today: { state: 'unavailable', data: null, errorCode: 'provider_reconnect_required' },
		})
		const user = userEvent.setup()
		render(<MemoryRouter><ProviderLinksContext.Provider value={{ links: {} }}><DashboardPage /></ProviderLinksContext.Provider></MemoryRouter>)
		expect(await screen.findByText('A saved game')).toBeInTheDocument()
		expect(screen.getByText('Connect your account')).toBeInTheDocument()
		await user.click(screen.getByRole('button', { name: 'Refresh' }))
		expect(mocks.requestRefresh).toHaveBeenCalledTimes(1)
		expect(screen.getByText('A saved game')).toBeInTheDocument()
	})
})
