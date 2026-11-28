import { useEffect, useMemo, useState } from 'react'
import { ExternalProviderLink, Icon, ModuleHeader } from '@/components/Shared'
import { ProviderModuleState } from '@/components/Shared/ProviderModuleState'
import { useUserPreferences } from '@/contexts/useUserPreferences'
import type { CalendarEvent } from '@/models/api/Calendar'
import { moduleService } from '@/services'
import './CalendarPage.scss'

const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const monthBounds = (date: Date) => ({
	from: new Date(Date.UTC(date.getFullYear(), date.getMonth(), 1)).toISOString(),
	to: new Date(Date.UTC(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999)).toISOString(),
})
const shiftMonth = (date: Date, amount: number) => new Date(date.getFullYear(), date.getMonth() + amount, 1)

const eventDay = (event: CalendarEvent, timeZone: string) => new Intl.DateTimeFormat('en-CA', {
	timeZone,
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
}).format(new Date(event.startAtUtc))

const formatEventTime = (event: CalendarEvent, timeZone: string) => event.isAllDay
	? 'All day'
	: new Intl.DateTimeFormat(undefined, { timeStyle: 'short', timeZone }).format(new Date(event.startAtUtc))

const buildDays = (month: Date) => {
	const first = new Date(month.getFullYear(), month.getMonth(), 1)
	const mondayOffset = (first.getDay() + 6) % 7
	return Array.from({ length: 42 }, (_, index) => new Date(month.getFullYear(), month.getMonth(), index - mondayOffset + 1))
}

export const CalendarPage = () => {
	const { preferences } = useUserPreferences()
	const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
	const [selectedDay, setSelectedDay] = useState<string | null>(null)
	const [events, setEvents] = useState<CalendarEvent[]>([])
	const [loading, setLoading] = useState(true)
	const [failure, setFailure] = useState<unknown>(null)
	const bounds = monthBounds(month)

	useEffect(() => {
		let active = true
		setLoading(true)
		setFailure(null)
		moduleService.calendarEvents(bounds.from, bounds.to)
			.then((result) => { if (active) setEvents(result) })
			.catch(reason => { if (active) setFailure(reason) })
			.finally(() => { if (active) setLoading(false) })
		return () => { active = false }
	}, [bounds.from, bounds.to])

	const days = useMemo(() => buildDays(month), [month])
	const eventsByDay = useMemo(() => {
		const grouped = new Map<string, CalendarEvent[]>()
		for (const event of events) {
			const key = eventDay(event, preferences.timezone)
			grouped.set(key, [...(grouped.get(key) ?? []), event])
		}
		return grouped
	}, [events, preferences.timezone])
	const title = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(month)
	const today = new Date()
	const todayKey = dayKey(today)
	const currentMonth = monthKey(today)
	const activeDay = selectedDay?.startsWith(monthKey(month)) ? selectedDay : monthKey(month) === currentMonth ? todayKey : dayKey(month)
	const agenda = failure != null ? [] : eventsByDay.get(activeDay) ?? []
	const dayLabel = (day: Date) => new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(day)
	const moveMonth = (amount: number) => {
		setSelectedDay(null)
		setMonth(current => shiftMonth(current, amount))
	}
	const jumpToToday = () => {
		setMonth(new Date(today.getFullYear(), today.getMonth(), 1))
		setSelectedDay(todayKey)
	}

	return <div className='calendar-page page-stack'>
		<ModuleHeader title='Calendar' description='Events and reminders from DoIt.' eyebrow={<ExternalProviderLink provider='doit'>DoIt</ExternalProviderLink>}
			actions={<button className='button-secondary' type='button' onClick={jumpToToday} disabled={activeDay === todayKey}><Icon name='today' />Today</button>} />

		{failure != null && <ProviderModuleState name='DoIt calendar' provider='doit' failure={failure} />}
		<div className='calendar-page__body'>
			<section className='calendar-month' aria-label={`${title} calendar`} aria-busy={loading}>
				<header className='calendar-month__header'>
					<h2>{title}</h2>
					<div className='calendar-page__controls'>
						<button type='button' className='button-secondary' onClick={() => moveMonth(-1)} aria-label='Previous month'><Icon name='chevronLeft' /></button>
						<button type='button' className='button-secondary' onClick={() => moveMonth(1)} aria-label='Next month'><Icon name='chevronRight' /></button>
					</div>
				</header>
				<div className='calendar-grid'>
					{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(weekday => <span className='calendar-grid__weekday' key={weekday}>{weekday}</span>)}
					{days.map(day => {
						const key = dayKey(day)
						const dayEvents = failure != null || loading ? [] : eventsByDay.get(key) ?? []
						const outside = day.getMonth() !== month.getMonth()
						return <button type='button' className={`calendar-day${outside ? ' is-outside' : ''}${key === todayKey ? ' is-today' : ''}`} key={key}
							aria-pressed={key === activeDay} aria-current={key === todayKey ? 'date' : undefined}
							aria-label={`${dayLabel(day)}${dayEvents.length ? `, ${dayEvents.length} ${dayEvents.length === 1 ? 'event' : 'events'}` : ''}`}
							onClick={() => { setSelectedDay(key); if (outside) setMonth(new Date(day.getFullYear(), day.getMonth(), 1)) }}>
							<span className='calendar-day__number'><time dateTime={key}>{day.getDate()}</time>{dayEvents.length > 0 && <span aria-hidden='true'>{dayEvents.length}</span>}</span>
							<span className='calendar-day__preview' aria-hidden='true'>
								{dayEvents.slice(0, 2).map(event => <span className={`calendar-event${event.isCancelled ? ' is-cancelled' : ''}`} key={event.id}>{event.title}</span>)}
								{dayEvents.length > 2 && <small>+{dayEvents.length - 2} more</small>}
							</span>
						</button>
					})}
				</div>
			</section>
			<section className='calendar-agenda' aria-labelledby='calendar-agenda-title'>
				<h2 id='calendar-agenda-title'>{dayLabel(new Date(`${activeDay}T12:00:00`))}</h2>
				{loading ? <p>Loading events…</p> : failure != null ? <p>Events are unavailable.</p> : !agenda.length ? <p>No events scheduled.</p> : <ul>{agenda.map(event => <li key={event.id}>
					<span>{formatEventTime(event, preferences.timezone)}{event.isCancelled ? ' · Cancelled' : ''}</span>
					<strong>{event.title}</strong>
					{event.zoneName && <small>{event.zoneName}</small>}{event.description && <p>{event.description}</p>}
				</li>)}</ul>}
			</section>
		</div>
	</div>
}
