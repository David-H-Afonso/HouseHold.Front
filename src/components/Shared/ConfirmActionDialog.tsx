import { useEffect, useId, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useModalFocus } from '@/hooks/useModalFocus'
import { Icon } from './Icons'

interface ConfirmActionDialogProps {
	open: boolean
	title: string
	description: string
	confirmLabel?: string
	labels?: { close: string; cancel: string; submitting: string }
	requiredPhrase?: string
	busy?: boolean
	error?: string | null
	children?: ReactNode
	onConfirm: () => void
	onCancel: () => void
}

export const ConfirmActionDialog = ({
	open,
	title,
	description,
	confirmLabel = 'Confirm',
	labels = { close: 'Close dialog', cancel: 'Cancel', submitting: 'Submitting…' },
	requiredPhrase,
	busy = false,
	error,
	children,
	onConfirm,
	onCancel,
}: ConfirmActionDialogProps) => {
	const [confirmation, setConfirmation] = useState('')
	const cancel = () => { if (!busy) onCancel() }
	const dialogRef = useModalFocus(open, cancel)
	const titleId = useId()
	const descriptionId = useId()
	const confirmationId = useId()
	const errorId = useId()
	const matches = !requiredPhrase || confirmation === requiredPhrase

	useEffect(() => {
		if (open) setConfirmation('')
	}, [open, requiredPhrase])

	if (!open) return null

	return createPortal(
		<div className='dialog-backdrop' role='presentation' onMouseDown={(event) => { if (event.target === event.currentTarget) cancel() }}>
			<div ref={dialogRef as RefObject<HTMLDivElement>} className='confirm-dialog' role='dialog' aria-modal='true' aria-labelledby={titleId} aria-describedby={descriptionId} aria-busy={busy} tabIndex={-1}>
				<form onSubmit={(event) => { event.preventDefault(); if (matches && !busy) onConfirm() }}>
					<div className='confirm-dialog__heading'>
						<h2 id={titleId}>{title}</h2>
						<button type='button' className='confirm-dialog__close' onClick={cancel} disabled={busy} aria-label={labels.close}><Icon name='close' /></button>
					</div>
					<p id={descriptionId}>{description}</p>
					{requiredPhrase && <label className='confirm-dialog__field' htmlFor={confirmationId}>
						<span>Enter <code>{requiredPhrase}</code> to continue</span>
						<input
							id={confirmationId}
							value={confirmation}
							onChange={(event) => setConfirmation(event.target.value)}
							autoComplete='off'
							autoCapitalize='off'
							spellCheck={false}
							disabled={busy}
							aria-invalid={Boolean(confirmation) && !matches}
							aria-describedby={error ? errorId : undefined}
						/>
					</label>}
					{children}
					{error && <p className='confirm-dialog__error' id={errorId} role='alert'>{error}</p>}
					<div className='confirm-dialog__actions'>
						<button type='button' className='button-secondary' onClick={cancel} disabled={busy}>{labels.cancel}</button>
						<button type='submit' className='button-danger' disabled={!matches || busy}>
							{busy ? labels.submitting : confirmLabel}
						</button>
					</div>
				</form>
			</div>
		</div>,
		document.body,
	)
}
