import React from 'react'
import { BrandMark } from '@/components/Shared'

interface EmptyLayoutProps {
	children: React.ReactNode
}

export const EmptyLayout: React.FC<EmptyLayoutProps> = ({ children }) => {
	return <div className='auth-shell'>
		<aside className='auth-shell__panel' aria-hidden='true'>
			<div className='auth-shell__wordmark'><BrandMark provider='household' />Household</div>
			<svg className='auth-shell__plan' viewBox='0 0 400 365' fill='none'>
				<g stroke='currentColor' strokeWidth='1' opacity='.45'>
					<path d='M25 35H375M25 330H375M35 25V340M365 25V340M25 29v12m350-12v12M25 324v12m350-12v12' />
					<path d='M56 70h267v240H56zM67 81h245v218H67zM148 81v218M237 81v218M67 173h245M67 244h245' strokeDasharray='2 4' />
				</g>
				<g stroke='currentColor' strokeWidth='2'>
					<path d='M56 67h268v239H56V67Zm10 10h248v219H66V77Z' />
					<path d='M75 174h55m44 0h58m43 0h30M146 86v43m0 43v79m0 35v10M249 84v90m0 43v79' />
					<path d='M130 174v-44a44 44 0 0 1 44 44M232 174v43a43 43 0 0 0 43-43M146 251h35a35 35 0 0 1-35 35M146 129h-43a43 43 0 0 0 43 43' strokeWidth='1' />
					<path d='M231 67h52m-52 10h52M56 104v48m10-48v48M274 296h32m-32 10h32' stroke='#c2d5ff' strokeWidth='3' />
					<path d='M89 223h33v39H89zM91 210h29M190 102h35v35h-35zM258 232h36v39h-36z' opacity='.55' strokeWidth='1' />
				</g>
			</svg>
			<p className='auth-shell__caption'>Private workspace</p>
		</aside>
		<div className='auth-shell__body'>
			<div className='auth-shell__mobile-wordmark'><BrandMark provider='household' />Household</div>
			{children}
		</div>
	</div>
}
