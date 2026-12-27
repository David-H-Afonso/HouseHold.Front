// ── Auth API models ────────────────────────────────────────────────────────

export interface LoginRequest {
	/** Email or user name. */
	email: string
	password: string
}

export interface LoginResponse {
	userId: string
	email: string
	userName: string
	isAdmin: boolean
	requiresPasswordChange: boolean
	accessToken: string
	refreshToken: string
	accessTokenExpiresAt: string
}

export interface RefreshRequest {
	refreshToken: string
	deviceName?: string
}

export interface RefreshResponse {
	accessToken: string
	refreshToken: string
	accessTokenExpiresAt: string
}

export interface LogoutRequest {
	refreshToken: string
}

export interface ChangePasswordRequest {
	currentPassword: string
	newPassword: string
}

export interface ChangePasswordResponse {
	code: 'password_changed'
	reauthenticationRequired: false
}

export interface UserSessionDto {
	id: string
	device: string | null
	startedAt: string
	lastUsedAt: string
	isCurrent: boolean
}

export interface MeResponse {
	userId: string
	email: string
	userName: string
	isAdmin: boolean
	requiresPasswordChange: boolean
}

export interface CreateUserRequest {
	email: string
	userName: string
	temporaryPassword?: string | null
	isAdmin?: boolean
}

export interface CreateUserResponse {
	user: UserDto
	temporaryPassword?: string | null
}

export interface UserDto {
	id: string
	email: string
	userName: string
	isAdmin: boolean
	isActive: boolean
	createdAt: string
	updatedAt: string
}
