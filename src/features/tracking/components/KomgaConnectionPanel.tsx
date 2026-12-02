import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Library } from 'lucide-react';
import { ConfirmActionDialog } from '@/components/Shared';
import { safeExternalUrl } from '@/utils';
import { ownedApi } from '../services/api';
import type { KomgaConnection } from '../types';
import './KomgaConnectionPanel.scss';

export function KomgaConnectionPanel({ userId, isAdmin, disabled, onChanged }: {
  userId: string; isAdmin: boolean; disabled?: boolean; onChanged?: () => void;
}) {
  const api = useMemo(() => ownedApi(userId), [userId]);
  const [connection, setConnection] = useState<KomgaConnection | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [editingAddress, setEditingAddress] = useState(false);
  const [editingKey, setEditingKey] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const request = new AbortController();
    void api.komgaConnection(request.signal).then(status => {
      if (!request.signal.aborted) setConnection(status);
    }).catch(() => {
      if (!request.signal.aborted) setError('No se pudo leer la configuración de Komga.');
    }).finally(() => {
      if (!request.signal.aborted) setLoading(false);
    });
    return () => request.abort();
  }, [api, attempt]);

  async function change(action: () => Promise<void>, message: string, saved?: () => void) {
    if (pending || disabled) return;
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      saved?.();
      setNotice(message);
      onChanged?.();
      try { setConnection(await api.komgaConnection()); }
      catch {
        setConnection(null);
        setError('Se guardó el cambio, pero no se pudo volver a leer su estado.');
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo completar el cambio de Komga.');
    } finally { setPending(false); }
  }

  function saveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = String(new FormData(event.currentTarget).get('origin') ?? '').trim();
    void change(() => api.saveKomgaServer(address), 'Dirección de Komga guardada.', () => setEditingAddress(false));
  }

  function saveKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const apiKey = String(new FormData(form).get('apiKey') ?? '').trim();
    void change(() => api.connectKomga(apiKey), 'Conexión con Komga guardada.', () => {
      form.reset();
      setEditingKey(false);
    });
  }

  const origin = safeExternalUrl(connection?.origin);
  const showAddress = connection && isAdmin && !connection.managedByEnvironment && (!origin || editingAddress);
  const busy = pending || disabled;

  return <section className="komga-connection-panel" id="connection-komga" lang="es" aria-label="Conexión de Komga">
    <header className="komga-connection-panel__heading">
      <div><Library size={19} aria-hidden="true" /><h2>Komga</h2></div>
      {connection && <span className={connection.connected ? 'komga-connection-panel__saved' : ''}>
        {connection.connected ? 'Clave guardada' : origin ? 'Sin conectar' : 'Falta la URL'}
      </span>}
    </header>
    {loading && <p role="status">Leyendo la conexión…</p>}
    {notice && <p className="notice-banner" role="status">{notice}</p>}
    {error && !disconnectOpen && <p className="error-banner" role="alert">{error}</p>}
    {!loading && !connection && <button className="button-secondary" type="button" onClick={() => {
      setLoading(true); setError(null); setAttempt(value => value + 1);
    }}>Reintentar</button>}
    {connection && <>
      {origin && <div className="komga-connection-panel__server">
        <a href={origin} target="_blank" rel="noopener noreferrer">Abrir Komga</a>
        {isAdmin && !connection.managedByEnvironment && !editingAddress && <button className="button-secondary" type="button" disabled={busy}
          onClick={() => { setEditingAddress(true); setError(null); setNotice(null); }}>Editar dirección</button>}
      </div>}
      {showAddress && <form className="komga-connection-panel__form" onSubmit={saveAddress}>
        <label>Dirección HTTPS de Komga
          <input name="origin" type="url" defaultValue={origin ?? ''} placeholder="https://komga.example.com" autoComplete="url" required maxLength={500} disabled={busy} />
        </label>
        <p>{origin ? 'Si cambias de servidor, será necesario vincular una clave del nuevo servidor.' : 'Guárdala una vez para activar el campo de la clave en Household.'}</p>
        <div className="komga-connection-panel__actions">
          <button className="button-primary" type="submit" disabled={busy}>Guardar dirección</button>
          {editingAddress && <button className="button-secondary" type="button" disabled={busy} onClick={() => setEditingAddress(false)}>Cancelar</button>}
        </div>
      </form>}
      {!origin && !showAddress && <p>Pide a un administrador de Household que guarde la dirección de Komga. Después podrás guardar tu clave aquí.</p>}
      {origin && !editingAddress && (connection.connected && !editingKey ? <>
        <p>La clave se conserva al cerrar el navegador y al reiniciar Household. Las consultas de la biblioteca continúan en segundo plano.</p>
        <div className="komga-connection-panel__actions">
          <button className="button-secondary" type="button" disabled={busy} onClick={() => { setEditingKey(true); setError(null); setNotice(null); }}>Cambiar clave</button>
          <button className="button-secondary" type="button" disabled={busy} onClick={() => { setError(null); setDisconnectOpen(true); }}>Desconectar Komga</button>
        </div>
      </> : <form className="komga-connection-panel__form" onSubmit={saveKey}>
        <p id="komga-key-help">En Komga, abre <strong>Ajustes de cuenta → Claves API</strong>, crea una clave para Household y pégala aquí una vez.</p>
        <label>Clave API de Komga
          <input name="apiKey" type="password" required minLength={16} maxLength={256} autoComplete="new-password" spellCheck={false} aria-describedby="komga-key-help" disabled={busy} />
        </label>
        <div className="komga-connection-panel__actions">
          <button className="button-primary" type="submit" disabled={busy}>{editingKey ? 'Guardar nueva clave' : 'Conectar Komga'}</button>
          {editingKey && <button className="button-secondary" type="button" disabled={busy} onClick={() => setEditingKey(false)}>Cancelar</button>}
        </div>
      </form>)}
    </>}
    <ConfirmActionDialog open={disconnectOpen} title="¿Desconectar Komga?"
      description="Household dejará de consultar tu biblioteca. Los seguimientos se conservan; puedes volver a vincular la misma biblioteca con una clave válida."
      confirmLabel="Desconectar" labels={{ close: 'Cerrar diálogo', cancel: 'Cancelar', submitting: 'Desconectando…' }}
      busy={pending} error={error} onCancel={() => { setDisconnectOpen(false); setError(null); }}
      onConfirm={() => void change(api.disconnectKomga, 'Komga desconectado.', () => setDisconnectOpen(false))} />
  </section>;
}
