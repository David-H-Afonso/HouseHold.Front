import { environment } from '@/environments';
import { customFetch, isApiError } from '@/utils/customFetch';
import type { BackupInspection, BackupRestoreResult, ConfigDocument, Dashboard, GameMutation, ImportPreview, KomgaConnection, KomgaSeries, Location, MangaProvider, MangaSearchGroup, MangaWatch, NewGame, NewSoftware, RefreshOptions, RefreshResult, ResolvedGame, SourceRefreshResponse, UpdateGame, UpdateSoftware, WidgetPreferences } from '../types';

const tracking = environment.apiRoutes.tracking.base;
export const mangaCoverPrefix = `${tracking}/manga/covers/`;

export class HttpError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export async function request<T>(path: string, method: Method = 'GET', body?: unknown, signal?: AbortSignal, expectedUser?: string, timeoutMs = 90_000): Promise<T> {
  try {
    return await customFetch<T>(`${tracking}${path}`, {
      method, body, signal, timeoutMs, headers: expectedUser ? { 'X-Household-Owner': expectedUser } : undefined,
    });
  } catch (reason) {
    if (!isApiError(reason)) throw reason;
    throw new HttpError(reason.detail ?? (reason.status === 429 ? 'Demasiadas consultas. Espera un momento.' : reason.status === 401 ? 'Tu sesión ha caducado.' : reason.message), reason.status);
  }
}

// Account identity is captured for the entire asynchronous action, not looked up from mutable global state.
export function ownedApi(userId: string) {
  const call = <T>(path: string, method: Method = 'GET', body?: unknown, signal?: AbortSignal) => request<T>(path, method, body, signal, userId);
  return {
    refresh: (options?: RefreshOptions) => call<SourceRefreshResponse>('/refresh', 'POST', options),
    detect: () => call<RefreshResult>('/software/detect', 'POST'),
    addSoftware: (value: NewSoftware) => call<{ id: string }>('/software', 'POST', value),
    updateSoftware: (id: string, value: UpdateSoftware) => call<void>(`/software/${id}`, 'PUT', value),
    setInstalled: (id: string, installedVersion: string | null, installedOn: string | null, locationId?: string | null) => call<void>(`/software/${id}/installed`, 'PATCH', {
      installedVersion, installedOn, ...(locationId === undefined ? {} : { locationId, updateLocation: true }),
    }),
    setLocation: (id: string, locationId: string | null) => call<void>(`/software/${id}/location`, 'PATCH', { locationId }),
    locations: () => call<Location[]>('/locations'),
    addLocation: (name: string) => call<Location>('/locations', 'POST', { name }),
    deleteSoftware: (id: string) => call<void>(`/software/${id}`, 'DELETE'),
    includeSoftware: (id: string, included: boolean) => call<void>(`/software/${id}/widget`, 'PATCH', { included }),
    resolveGame: (sourceUrl: string, signal?: AbortSignal) => call<ResolvedGame>('/games/resolve', 'POST', { sourceUrl }, signal),
    addGame: (value: NewGame) => call<GameMutation>('/games', 'POST', value),
    updateGame: (id: string, value: UpdateGame) => call<GameMutation>(`/games/${id}`, 'PUT', value),
    pairGame: (id: string, sourceUrl?: string | null) => call<GameMutation>(`/games/${id}/counterpart`, 'POST', { sourceUrl }),
    setTarget: (id: string, targetCents: number | null) => call<void>(`/games/${id}/target`, 'PATCH', { targetCents }),
    deleteGame: (id: string) => call<void>(`/games/${id}`, 'DELETE'),
    includeGame: (id: string, included: boolean) => call<void>(`/games/${id}/widget`, 'PATCH', { included }),
    searchManga: (title: string, signal?: AbortSignal) => call<MangaSearchGroup[]>(`/manga/search?q=${encodeURIComponent(title)}`, 'GET', undefined, signal),
    mangaCover: (path: string, signal: AbortSignal) => {
      if (!path.startsWith(mangaCoverPrefix)) return Promise.reject(new Error('Invalid cover path'));
      return call<Blob>(path.slice(tracking.length), 'GET', undefined, signal);
    },
    followManga: (provider: MangaProvider, sourceId: string) => call<MangaWatch>('/manga', 'POST', { provider, sourceId }),
    refreshManga: (id: string) => call<MangaWatch>(`/manga/${id}/refresh`, 'POST'),
    seeMangaChapter: (id: string, chapterKey: string) => call<void>(`/manga/${id}/seen`, 'PATCH', { chapterKey }),
    linkMangaSources: (id: string, sourceIds: string[]) => call<void>(`/manga/${id}/link`, 'POST', { sourceIds }),
    unlinkMangaSource: (id: string) => call<void>(`/manga/${id}/link`, 'DELETE'),
    unfollowManga: (id: string) => call<void>(`/manga/${id}`, 'DELETE'),
    komgaConnection: async (signal?: AbortSignal): Promise<KomgaConnection> => {
      try {
        return await call<KomgaConnection>('/komga/connection', 'GET', undefined, signal);
      } catch (reason) {
        // Household API 2.1 only has PUT and DELETE at this path, and reports the status in the dashboard.
        if (!(reason instanceof HttpError) || ![404, 405].includes(reason.status)) throw reason;
        const { komga } = await call<Pick<Dashboard, 'komga'>>('/dashboard', 'GET', undefined, signal);
        return { origin: komga?.origin ?? null, connected: komga?.connected === true, managedByEnvironment: true };
      }
    },
    saveKomgaServer: (origin: string) => call<void>('/komga/server', 'PUT', { origin }),
    connectKomga: (apiKey: string) => call<void>('/komga/connection', 'PUT', { apiKey }),
    disconnectKomga: () => call<void>('/komga/connection', 'DELETE'),
    searchKomga: (title: string, signal?: AbortSignal) => call<KomgaSeries[]>(`/komga/search?q=${encodeURIComponent(title)}`, 'GET', undefined, signal),
    linkKomga: (watchId: string, seriesId: string) => call<void>(`/komga/manga/${watchId}`, 'PUT', { seriesId }),
    refreshKomga: (watchId: string) => call<void>(`/komga/manga/${watchId}/refresh`, 'POST'),
    unlinkKomga: (watchId: string) => call<void>(`/komga/manga/${watchId}`, 'DELETE'),
    preferences: () => call<WidgetPreferences>('/preferences'),
    savePreferences: (value: WidgetPreferences) => call<WidgetPreferences>('/preferences', 'PUT', value),
    exportConfiguration: () => call<ConfigDocument>('/configuration'),
    previewConfiguration: (value: unknown) => call<ImportPreview>('/configuration/preview', 'POST', value),
    importConfiguration: (value: unknown) => call<ImportPreview>('/configuration/import', 'POST', value),
    inspectBackup: (file: File, signal: AbortSignal) => call<BackupInspection>('/restore/inspect', 'POST', file, signal),
    restoreBackup: (file: File, sourceAccount: string, fingerprint: string, copyWidgetPreferences: boolean, signal: AbortSignal) =>
      call<BackupRestoreResult>(`/restore/apply?${new URLSearchParams({ sourceAccount, fingerprint, copyWidgetPreferences: String(copyWidgetPreferences) })}`, 'POST', file, signal),
  };
}
