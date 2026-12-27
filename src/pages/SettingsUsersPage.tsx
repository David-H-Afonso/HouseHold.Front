import { useEffect, useState, type FormEvent } from 'react'
import { ConfirmActionDialog, ModuleHeader } from '@/components/Shared'
import type { UserDto } from '@/models/api/Auth'
import { authService, operationsService } from '@/services'
import { ModuleState, OneUseSecret } from '@/components/Shared'
import { useUserPreferences } from '@/contexts/useUserPreferences'

type OneUseValue = { title: string; value: string; detail: string }

const UserEditor = ({ user, onUpdated, onNotice, onSecret, onError }: { user: UserDto; onUpdated: (user: UserDto) => void; onNotice: (message: string) => void; onSecret: (secret: OneUseValue) => void; onError: (message: string) => void }) => {
	const [draft, setDraft] = useState(user)
	const [saving, setSaving] = useState(false)
	const [confirmReset, setConfirmReset] = useState(false)
	const [resetting, setResetting] = useState(false)
	const [resetError, setResetError] = useState<string | null>(null)
	const [newPassword, setNewPassword] = useState('')
	const save = async () => {
		setSaving(true)
		try {
			const updated = await operationsService.updateUser(user.id, { userName: draft.userName, email: draft.email, isAdmin: draft.isAdmin, isActive: draft.isActive })
			onUpdated(updated)
			onNotice(`${updated.userName} was updated.`)
		} catch { onError('The user could not be updated. The final active administrator cannot be removed.') }
		finally { setSaving(false) }
	}
	const reset = async () => {
		setResetting(true)
		setResetError(null)
		try {
			const result = await operationsService.resetPassword(user.id, newPassword)
			if (result.temporaryPassword) onSecret({ title: `Temporary password for ${user.userName}`, value: result.temporaryPassword, detail: 'Copy it now and share it through a trusted channel. It will not be shown again.' })
			else onNotice(`Password changed for ${user.userName}.`)
			setConfirmReset(false)
		} catch { setResetError('The password could not be reset.') }
		finally { setResetting(false) }
	}
	return <article>
		<div className='user-editor__identity'><label><span>Name</span><input name={`userName-${user.id}`} value={draft.userName} onChange={event => setDraft({ ...draft, userName: event.target.value })} /></label><label><span>Email</span><input name={`email-${user.id}`} type='email' value={draft.email} onChange={event => setDraft({ ...draft, email: event.target.value })} autoComplete='email' spellCheck={false} /></label></div>
		<label className='user-editor__select'><span>Role</span><select name={`role-${user.id}`} value={draft.isAdmin ? 'admin' : 'member'} onChange={event => setDraft({ ...draft, isAdmin: event.target.value === 'admin' })}><option value='member'>Member</option><option value='admin'>Admin</option></select></label>
		<label className='switch-field user-editor__active'><input type='checkbox' checked={draft.isActive} onChange={event => setDraft({ ...draft, isActive: event.target.checked })} /><span aria-hidden='true' /><div><strong>{draft.isActive ? 'Active' : 'Disabled'}</strong><small>Account access</small></div></label>
		<div className='user-editor__actions'><button type='button' onClick={() => { setResetError(null); setNewPassword(''); setConfirmReset(true) }}>Reset password</button><button type='button' onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : 'Save user'}</button></div>
		<ConfirmActionDialog open={confirmReset} title={`Reset password for ${user.userName}?`} description='This closes their sessions. Leave it empty to create a temporary password they must change.' confirmLabel='Reset password' busy={resetting} error={resetError} onCancel={() => setConfirmReset(false)} onConfirm={() => void reset()}><label className='confirm-dialog__field'><span>New password</span><input type='password' value={newPassword} onChange={event => setNewPassword(event.target.value)} autoComplete='new-password' maxLength={128} disabled={resetting} /></label></ConfirmActionDialog>
	</article>
}

export const SettingsUsersPage = () => {
	const { preferences } = useUserPreferences()
	const [users, setUsers] = useState<UserDto[]>([])
	const [loading, setLoading] = useState(true)
	const [notice, setNotice] = useState<string | null>(null)
	const [oneUseValue, setOneUseValue] = useState<OneUseValue | null>(null)
	const [error, setError] = useState<string | null>(null)
	const [submitting, setSubmitting] = useState<'invite' | 'create' | null>(null)

	useEffect(() => {
		let active = true
		operationsService.users().then((result) => { if (active) setUsers(result) }).catch(() => { if (active) setError('Household users could not be loaded.') }).finally(() => { if (active) setLoading(false) })
		return () => { active = false }
	}, [])

	const createUser = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		if (submitting) return
		const element = event.currentTarget
		const form = new FormData(element)
		setSubmitting('create')
		setError(null)
		setOneUseValue(null)
		try {
			const result = await authService.adminCreateUser({ email: String(form.get('email')), userName: String(form.get('userName')), temporaryPassword: String(form.get('password')), isAdmin: form.get('role') === 'Admin' })
			setUsers((current) => [...current, result.user])
			element.reset()
			if (result.temporaryPassword) setOneUseValue({ title: `Temporary password for ${result.user.userName}`, value: result.temporaryPassword, detail: 'Copy it now and share it through a trusted channel. It will not be shown again.' })
			setNotice(`${result.user.userName} was created. ${result.temporaryPassword ? 'Their temporary password must be changed after sign-in.' : 'They can sign in now.'}`)
		} catch { setError('The user could not be created. The name or the email may already be in use.') }
		finally { setSubmitting(null) }
	}

	const invite = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		if (submitting) return
		const element = event.currentTarget
		const form = new FormData(element)
		setSubmitting('invite')
		setError(null)
		setOneUseValue(null)
		try {
			const result = await operationsService.createInvitation({ email: String(form.get('email')), userName: String(form.get('userName')), isAdmin: form.get('role') === 'Admin', expiresInHours: Number(form.get('expiresInHours')) })
			const inviteUrl = `${window.location.origin}/invite#token=${encodeURIComponent(result.token)}`
			setOneUseValue({ title: 'Single-use invitation link', value: inviteUrl, detail: `Expires ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: preferences.timezone }).format(new Date(result.expiresAt))}. Copy it now and share it through a trusted channel.` })
			setNotice('Invitation created. Its one-use link is shown separately below.')
			element.reset()
		} catch { setError('The invitation could not be created.') }
		finally { setSubmitting(null) }
	}

	return <div className='settings-page settings-users'>
		<ModuleHeader title='Users' description='Invite people and manage access to Household.' />
		{notice && <p className='notice-banner' role='status'>{notice}</p>}{error && <p className='error-banner' role='alert'>{error}</p>}
		{oneUseValue && <OneUseSecret {...oneUseValue} onDismiss={() => setOneUseValue(null)} />}
		<section className='settings-section'><div><h3>Household users</h3><p>Changes revoke active sessions when identity, role or access changes. The final administrator is protected by the server.</p></div>{loading ? <ModuleState kind='loading' title='Loading users'>Checking Household accounts.</ModuleState> : users.length === 0 ? <p className='muted'>No users were returned.</p> : <div className='users-list'>{users.map((user) => <UserEditor key={user.id} user={user} onUpdated={(updated) => setUsers((current) => current.map((item) => item.id === updated.id ? updated : item))} onNotice={setNotice} onSecret={setOneUseValue} onError={setError} />)}</div>}</section>
		<div className='settings-users__forms'>
			<details className='settings-section settings-user-entry'><summary>Invite someone</summary>
				<form className='settings-form-card' aria-label='Create invitation' onSubmit={invite}><p>Send a single-use link so the invitee can set their password.</p><label className='settings-field'><span>Name</span><input name='userName' required /></label><label className='settings-field'><span>Email</span><input name='email' type='email' required /></label><label className='settings-field'><span>Role</span><select name='role'><option>Member</option><option>Admin</option></select></label><label className='settings-field'><span>Expires</span><select name='expiresInHours' defaultValue='24'><option value='1'>1 hour</option><option value='24'>24 hours</option><option value='72'>3 days</option></select></label><button className='button-primary' type='submit' disabled={submitting !== null}>{submitting === 'invite' ? 'Creating…' : 'Create invitation'}</button></form>
			</details>
			<details className='settings-section settings-user-entry'><summary>Create a user directly</summary>
				<form className='settings-form-card' aria-label='Create user' onSubmit={createUser}><p>Leave the password empty to create a temporary one, to be changed after sign-in.</p><label className='settings-field'><span>Name</span><input name='userName' required /></label><label className='settings-field'><span>Email</span><input name='email' type='email' required /></label><label className='settings-field'><span>Password</span><input name='password' type='password' maxLength={128} autoComplete='new-password' /></label><label className='settings-field'><span>Role</span><select name='role'><option>Member</option><option>Admin</option></select></label><button className='button-primary' type='submit' disabled={submitting !== null}>{submitting === 'create' ? 'Creating…' : 'Create user'}</button></form>
			</details>
		</div>
	</div>
}
