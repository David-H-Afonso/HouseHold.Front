import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

export default function Dialog({ title, children, onClose, busy = false }: { title: string; children: ReactNode; onClose: () => void; busy?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // Capture before React mounts an auto-focused field inside the dialog.
  const [previouslyFocused] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => {
    const dialog = ref.current!;
    const root = document.documentElement;
    const overflow = root.style.overflow;
    const gutter = root.style.scrollbarGutter;
    const compact = window.matchMedia('(max-width: 600px)').matches;
    if (!compact) root.style.scrollbarGutter = 'stable';
    root.style.overflow = 'hidden';
    dialog.showModal();
    const title = dialog.querySelector<HTMLElement>('.dialog-header h2');
    const firstField = compact ? null : dialog.querySelector<HTMLElement>('input:not(:disabled), select:not(:disabled)');
    const cancel = dialog.querySelector<HTMLElement>('.dialog-actions button[type="button"]');
    (firstField ?? cancel ?? title)?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      root.style.overflow = overflow;
      root.style.scrollbarGutter = gutter;
      (previouslyFocused?.isConnected ? previouslyFocused : document.getElementById('main-content'))?.focus({ preventScroll: true });
    };
  }, [previouslyFocused]);
  return <dialog ref={ref} className="dialog" aria-labelledby={titleId} aria-busy={busy} onKeyDown={event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    if (!busy) onClose();
  }} onCancel={event => {
    event.preventDefault();
    if (!busy) onClose();
  }}>
    <div className="dialog-header"><h2 id={titleId} tabIndex={-1}>{title}</h2><button type="button" className="icon-button" aria-label="Cerrar diálogo" disabled={busy} onClick={onClose}><X size={20} aria-hidden="true" /></button></div>
    {children}
  </dialog>;
}
