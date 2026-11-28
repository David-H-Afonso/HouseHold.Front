import { useNavigate } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { selectCurrentUser, selectRefreshToken } from '@/store/features/auth/selector'
import { logout } from '@/store/features/auth/authSlice'
import { authService } from '@/services'

export const useSignOut = () => {
	const user = useAppSelector(selectCurrentUser)
	const refreshToken = useAppSelector(selectRefreshToken)
	const dispatch = useAppDispatch()
	const navigate = useNavigate()
	return async () => {
		try { if (refreshToken) await authService.logout(refreshToken) }
		catch { /* The local session can still be closed when Household is offline. */ }
		finally {
			try { if (user) sessionStorage.removeItem(`household.tracking.v1.${user.userId}`) } catch { /* Optional cache. */ }
			dispatch(logout())
			navigate('/login', { replace: true })
		}
	}
}
