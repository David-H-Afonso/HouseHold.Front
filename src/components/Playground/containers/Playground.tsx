import { useId, useState } from 'react'
import { ModuleHeader } from '@/components/Shared'
import { useAppSelector } from '@/store/hooks'
import { selectIsAdmin } from '@/store/features/auth'
import { AuthSection } from '../sections/AuthSection'
import { AdminSection } from '../sections/AdminSection'
import { FoodItemsSection } from '../sections/FoodItemsSection'
import { DishTemplatesSection } from '../sections/DishTemplatesSection'
import { MealEntriesSection } from '../sections/MealEntriesSection'
import { HomeSection } from '../sections/HomeSection'

type Tab = 'auth' | 'admin' | 'food' | 'dish' | 'meals' | 'home'

const ALL_TABS: { id: Tab; label: string; adminOnly?: boolean }[] = [
	{ id: 'auth', label: 'Session' },
	{ id: 'admin', label: 'Accounts', adminOnly: true },
	{ id: 'food', label: 'Food items' },
	{ id: 'dish', label: 'Recipes' },
	{ id: 'meals', label: 'Meal history' },
	{ id: 'home', label: 'Home data' },
]

const Playground = () => {
	const isAdmin = useAppSelector(selectIsAdmin)
	const [activeTab, setActiveTab] = useState<Tab>('auth')
	const tabId = useId()

	const visibleTabs = ALL_TABS.filter((t) => !t.adminOnly || isAdmin)

	return (
		<div className='playground page-stack'>
			<ModuleHeader title='API playground' description='Test Household endpoints from this development workspace.' />
			<nav className='playground__tabs' role='tablist' aria-label='API sections'>
				{visibleTabs.map((t, index) => (
					<button
						key={t.id}
						id={`${tabId}-${t.id}`}
						aria-controls={`${tabId}-panel`}
						role='tab'
						aria-selected={activeTab === t.id}
						tabIndex={activeTab === t.id ? 0 : -1}
						className={`playground__tab${activeTab === t.id ? ' playground__tab--active' : ''}`}
						onKeyDown={event => {
							const end = visibleTabs.length - 1
							const positions: Partial<Record<string, number>> = { ArrowRight: index === end ? 0 : index + 1, ArrowLeft: index === 0 ? end : index - 1, Home: 0, End: end }
							const next = positions[event.key]
							if (next === undefined) return
							event.preventDefault()
							const target = visibleTabs[next].id
							setActiveTab(target)
							document.getElementById(`${tabId}-${target}`)?.focus()
						}}
						onClick={() => setActiveTab(t.id)}>
						{t.label}
					</button>
				))}
			</nav>

			<div className='playground__content' role='tabpanel' id={`${tabId}-panel`} aria-labelledby={`${tabId}-${activeTab}`}>
				{activeTab === 'auth' && <AuthSection />}
				{activeTab === 'admin' && isAdmin && <AdminSection />}
				{activeTab === 'food' && <FoodItemsSection />}
				{activeTab === 'dish' && <DishTemplatesSection />}
				{activeTab === 'meals' && <MealEntriesSection />}
				{activeTab === 'home' && <HomeSection />}
			</div>
		</div>
	)
}

export default Playground
