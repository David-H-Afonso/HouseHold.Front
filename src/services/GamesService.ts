import { environment } from '@/environments'
import type {
	GameModuleItem,
	GamesModuleList,
	GameStatusOption,
	GamesSummary,
} from '@/models/api/Games'
import { customFetch } from '@/utils/customFetch'

const { games } = environment.apiRoutes

class GamesService {
	list(params: { search?: string; statusId?: number; page?: number; pageSize?: number }, signal?: AbortSignal): Promise<GamesModuleList> {
		return customFetch<GamesModuleList>(games.base, { params, signal })
	}

	get(id: number): Promise<GameModuleItem> {
		return customFetch<GameModuleItem>(games.byId(id))
	}

	statuses(signal?: AbortSignal): Promise<GameStatusOption[]> {
		return customFetch<GameStatusOption[]>(games.statuses, { signal })
	}

	summary(): Promise<GamesSummary> {
		return customFetch<GamesSummary>(games.summary)
	}

	updateStatus(id: number, statusId: number): Promise<GameModuleItem> {
		return customFetch<GameModuleItem>(games.status(id), { method: 'PATCH', body: { statusId } })
	}

}

export const gamesService = new GamesService()
