import { useEffect, useState } from 'react'
import { ExternalProviderLink, HorizontalScroller, Icon, ModuleHeader, ModuleState } from '@/components/Shared'
import { FallbackImage } from '@/components/Shared/FallbackImage'
import { ProviderModuleState } from '@/components/Shared/ProviderModuleState'
import type { JellyfinMediaItem, JellyfinModuleResponse } from '@/models/api/Operations'
import { operationsService } from '@/services'
import { safeExternalUrl } from '@/utils'
import './JellyfinPage.scss'

const JellyfinCard = ({ item, featured = false }: { item: JellyfinMediaItem; featured?: boolean }) => {
	const url = safeExternalUrl(item.openUrl)
	const remainingMinutes = item.runTimeTicks && item.playbackPositionTicks ? Math.max(0, Math.round((item.runTimeTicks - item.playbackPositionTicks) / 600_000_000)) : null
	const className = `jellyfin-card${featured ? ' jellyfin-card--featured' : ''}`
	const content = <>
		<div className='jellyfin-card__art'><FallbackImage src={item.imageUrl} alt='' fallbackLabel={`${item.seriesName ?? item.name} artwork`} />{url && <span><Icon name='media' /></span>}{item.progressPercent != null && <i style={{ width: `${Math.min(100, Math.max(0, item.progressPercent))}%` }} />}</div>
		<div>{featured && <small>Last played</small>}<strong>{item.seriesName ?? item.name}</strong>{item.seriesName && <span>{item.name}</span>}
			<small>{item.parentIndexNumber && item.indexNumber ? `S${item.parentIndexNumber} E${item.indexNumber}` : 'Ready to play'}{remainingMinutes ? ` · ${remainingMinutes} min left` : ''}</small>
			{featured && url && <span className='jellyfin-card__resume'>Continue in Jellyfin <Icon name='external' /></span>}</div>
	</>
	return url ? <a className={className} href={url} target='_blank' rel='noopener noreferrer'>{content}</a> : <article className={className}>{content}</article>
}

export const JellyfinPage = () => {
	const [data, setData] = useState<JellyfinModuleResponse | null>(null)
	const [loading, setLoading] = useState(true)
	const [failure, setFailure] = useState<unknown>(null)
	useEffect(() => { let active = true; operationsService.jellyfin().then((result) => { if (active) setData(result) }).catch(reason => { if (active) setFailure(reason) }).finally(() => { if (active) setLoading(false) }); return () => { active = false } }, [])
	return <div className='jellyfin-page page-stack'>
		<ModuleHeader title='Resume' eyebrow='Jellyfin' actions={data?.openUrl ? <ExternalProviderLink className='button-secondary' href={data.openUrl}>Open Jellyfin</ExternalProviderLink> : undefined} />
		{loading && <ModuleState kind='loading' title='Opening Jellyfin'>Loading media for your mapped Jellyfin profile.</ModuleState>}
		{failure != null && <ProviderModuleState name='Jellyfin' provider='jellyfin' failure={failure} />}
		{data && failure == null && <>
			<section className='jellyfin-section'><header><h2>Continue watching</h2><span>{data.continueWatching.length}</span></header>{data.continueWatching.length ? <>
				<JellyfinCard item={data.continueWatching[0]} featured />
				{data.continueWatching.length > 1 && <HorizontalScroller label='More titles in progress'><div className='jellyfin-row'>{data.continueWatching.slice(1).map(item => <JellyfinCard key={item.id} item={item} />)}</div></HorizontalScroller>}
			</> : <ModuleState kind='empty' title='Nothing in progress'>Partly watched titles appear here.</ModuleState>}</section>
			<section className='jellyfin-section'><header><h2>Next up</h2><span>{data.nextUp.length}</span></header>{data.nextUp.length ? <HorizontalScroller label='Next Up'><div className='jellyfin-row'>{data.nextUp.map((item) => <JellyfinCard key={item.id} item={item} />)}</div></HorizontalScroller> : <ModuleState kind='empty' title='No next episodes'>Your profile has no episodes queued.</ModuleState>}</section>
		</>}
	</div>
}
