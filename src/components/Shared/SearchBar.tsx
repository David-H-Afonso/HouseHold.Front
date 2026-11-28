import { Icon } from './Icons'

interface SearchBarProps {
	value: string
	placeholder?: string
	onChange: (value: string) => void
}

export const SearchBar = ({ value, placeholder = 'Search', onChange }: SearchBarProps) => {
	return (
		<label className='search-bar'>
			<span className='sr-only'>Search</span>
			<Icon name='search' className='search-bar__icon' />
			<input name='search' type='search' value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} autoComplete='off' />
		</label>
	)
}
