import { useCallback, useEffect, useRef, useState } from 'react'
import { dashboardService, type DashboardReadings } from '@/services/DashboardService'

export const useDashboardReadings = (enabled: boolean) => {
	const [data, setData] = useState<DashboardReadings>({})
	const [error, setError] = useState<string | null>(null)
	const [refreshing, setRefreshing] = useState(false)
	const request = useRef<AbortController | null>(null)
	const followUp = useRef<number | null>(null)

	const reload = useCallback(async () => {
		request.current?.abort()
		const controller = new AbortController()
		request.current = controller
		try {
			const readings = await dashboardService.readings(controller.signal)
			if (controller.signal.aborted) return
			setData(readings)
			setError(null)
		} catch {
			if (!controller.signal.aborted) setError('Household could not read the dashboard. Previously loaded cards are still visible.')
		} finally {
			if (request.current === controller) request.current = null
		}
	}, [])

	useEffect(() => {
		if (!enabled) return
		void reload()
		const reloadWhenVisible = () => {
			if (document.visibilityState === 'visible' && !request.current) void reload()
		}
		const timer = window.setInterval(reloadWhenVisible, 15_000)
		document.addEventListener('visibilitychange', reloadWhenVisible)
		return () => {
			request.current?.abort()
			window.clearInterval(timer)
			if (followUp.current !== null) window.clearTimeout(followUp.current)
			document.removeEventListener('visibilitychange', reloadWhenVisible)
		}
	}, [enabled, reload])

	const refresh = async () => {
		setRefreshing(true)
		try {
			await dashboardService.requestRefresh()
			if (followUp.current !== null) window.clearTimeout(followUp.current)
			followUp.current = window.setTimeout(() => {
				followUp.current = null
				void reload()
				setRefreshing(false)
			}, 5_000)
		} catch {
			setError('A refresh could not be queued. Household will keep its normal update schedule.')
			setRefreshing(false)
		}
	}

	return { data, error, refreshing, reload, refresh }
}
