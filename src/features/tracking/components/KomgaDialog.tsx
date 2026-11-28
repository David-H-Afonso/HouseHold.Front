import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LoaderCircle, Search } from 'lucide-react';
import type { KomgaSeries } from '../types';
import { HttpError, type ownedApi } from '../services/api';
import Dialog from './Dialog';
import type { Mutate } from './WatchDialog';

interface Props {
  watchId: string;
  mangaTitle: string;
  client: ReturnType<typeof ownedApi>;
  mutate: Mutate;
  onClose: () => void;
  onSessionLost: () => void;
}

export default function KomgaDialog({ watchId, mangaTitle, client, mutate, onClose, onSessionLost }: Props) {
  const [title, setTitle] = useState(mangaTitle);
  const [results, setResults] = useState<KomgaSeries[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const search = useRef<AbortController | null>(null);
  useEffect(() => () => search.current?.abort(), []);

  async function link() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try { await mutate(() => client.linkKomga(watchId, selected), 'Serie vinculada a Komga.'); onClose(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'No se pudo vincular la serie.'); }
    finally { setBusy(false); }
  }

  async function find(event: FormEvent) {
    event.preventDefault();
    const query = title.trim();
    if (query.length < 2) return;
    search.current?.abort();
    const abort = new AbortController();
    search.current = abort;
    setSearching(true);
    setResults(null);
    setSelected(null);
    setError(null);
    try {
      const hits = await client.searchKomga(query, abort.signal);
      if (!abort.signal.aborted) setResults(hits);
    } catch (reason) {
      if (abort.signal.aborted) return;
      if (reason instanceof HttpError && reason.status === 401) onSessionLost();
      else setError(reason instanceof Error ? reason.message : 'No se pudo buscar en Komga.');
    } finally { if (!abort.signal.aborted) setSearching(false); }
  }

  return <Dialog title="Vincular con Komga" onClose={onClose} busy={busy}>
    <div className="dialog-body komga-fields">
      <p className="form-intro">Selecciona la serie de tu biblioteca para <strong>{mangaTitle}</strong>.</p>
      <form className="manga-search" role="search" aria-label="Buscar en Komga" onSubmit={find}>
        <label className="search-input"><Search size={16} aria-hidden="true" /><span className="sr-only">Título en Komga</span>
          <input type="search" value={title} onChange={event => setTitle(event.target.value)} maxLength={150} disabled={busy} />
        </label>
        <button type="submit" className="button secondary" disabled={busy || searching || title.trim().length < 2}>
          {searching ? 'Buscando…' : 'Buscar'}
        </button>
      </form>
      {results && (results.length === 0 ? <p className="form-intro">No hay coincidencias en las bibliotecas de esta cuenta.</p> :
        <fieldset className="manga-link-choices" disabled={busy}>
          <legend className="sr-only">Series de Komga</legend>
          {results.map(series => <label className="manga-link-choice" key={series.id}>
            <input type="radio" name="komga-series" checked={selected === series.id} onChange={() => setSelected(series.id)} />
            <span><strong>{series.title}</strong><small>{series.bookCount} {series.bookCount === 1 ? 'libro' : 'libros'}</small></span>
          </label>)}
        </fieldset>)}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
    <div className="dialog-actions">
      <button className="button secondary" type="button" onClick={onClose} disabled={busy}>Cancelar</button>
      <button className="button primary" type="button" disabled={busy || !selected} onClick={() => void link()}>
        {busy && <LoaderCircle size={16} className="spinning" />}Vincular
      </button>
    </div>
  </Dialog>;
}
