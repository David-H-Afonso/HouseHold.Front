import { useState, type FormEvent } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { loginUser } from '@/store/features/auth/authSlice'
import { selectAuthLoading, selectAuthError } from '@/store/features/auth/selector'
import { Icon } from '@/components/Shared'

export const Login = ({ defaultDestination = '/dashboard' }: { defaultDestination?: string }) => {
	const dispatch = useAppDispatch()
	const navigate = useNavigate()
	const location = useLocation()
	const loading = useAppSelector(selectAuthLoading)
	const error = useAppSelector(selectAuthError)

	const [email, setEmail] = useState('')
	const [password, setPassword] = useState('')
	const [passwordVisible, setPasswordVisible] = useState(false)

	const locationState = location.state as { from?: { pathname?: string; search?: string; hash?: string }; message?: string } | null
	const destination = locationState?.from
	const requestedPath = destination?.pathname
	const safePath = requestedPath?.startsWith('/') && !requestedPath.startsWith('//') ? requestedPath : defaultDestination
	const from = safePath === requestedPath
		? `${safePath}${destination?.search?.startsWith('?') ? destination.search : ''}${destination?.hash?.startsWith('#') ? destination.hash : ''}`
		: safePath
	const message = locationState?.message

	const handleSubmit = async (e: FormEvent) => {
		e.preventDefault()
		const result = await dispatch(loginUser({ email, password }))
		if (loginUser.fulfilled.match(result)) {
			navigate(result.payload.requiresPasswordChange ? '/change-password' : from, { replace: true })
		}
	}

	return (
		<main className='login' aria-label='Household sign in'>
			<div className='login__card'>
				<h1 className='login__title'>Sign in</h1>
				<p className='login__subtitle'>Use your Household account.</p>
				{message && <p className='notice-banner' role='status'>{message}</p>}

				<form className='login__form' onSubmit={handleSubmit}>
					<div className='login__field'>
						<label htmlFor='email'>User name or email</label>
						<input
							id='email'
							name='email'
							type='text'
							autoCapitalize='none'
							maxLength={320}
							value={email}
							onChange={(e) => setEmail(e.target.value)}
							autoComplete='username'
							spellCheck={false}
							required
						/>
					</div>

					<div className='login__field'>
						<label htmlFor='password'>Password</label>
						<div className='login__password'>
							<input
								id='password'
								name='password'
								type={passwordVisible ? 'text' : 'password'}
								value={password}
								onChange={(e) => setPassword(e.target.value)}
								autoComplete='current-password'
								spellCheck={false}
								required
							/>
							<button type='button' aria-label={passwordVisible ? 'Hide password' : 'Show password'} aria-controls='password' onClick={() => setPasswordVisible(value => !value)}><Icon name={passwordVisible ? 'eyeOff' : 'eye'} /></button>
						</div>
					</div>

					{error && <p className='login__error' role='alert'>{error}</p>}

					<button className='login__submit' type='submit' disabled={loading}>
						{loading ? 'Signing in…' : 'Sign in'}
					</button>
				</form>
			</div>
		</main>
	)
}
