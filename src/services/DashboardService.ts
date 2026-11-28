import { environment } from '@/environments'
import type { DashboardResponse } from '@/models/api/Integrations'
import type { DashboardWidgetId } from '@/models/api/Preferences'
import { customFetch } from '@/utils/customFetch'

export type DashboardReading = {
	state: 'ready' | 'stale' | 'pending' | 'unavailable'
	data: unknown
	lastSuccessAt: string | null
	lastAttemptAt: string | null
	errorCode: string | null
}

export type DashboardReadings = Partial<Record<DashboardWidgetId, DashboardReading>>

class DashboardService {
	getDashboard(): Promise<DashboardResponse> {
		return customFetch<DashboardResponse>(environment.apiRoutes.dashboard.base)
	}

	async readings(signal: AbortSignal): Promise<DashboardReadings> {
		const readings = await customFetch<Record<string, DashboardReading>>(environment.apiRoutes.dashboard.readings, { signal })
		return { ...readings, 'app-status': readings.apps, today: readings.doit, workflows: readings['github-actions'] }
	}

	requestRefresh(): Promise<void> {
		return customFetch<void>(environment.apiRoutes.dashboard.refresh, { method: 'POST' })
	}
}

export const dashboardService = new DashboardService()
