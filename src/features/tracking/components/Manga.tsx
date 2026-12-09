import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, BookOpen, Check, ChevronDown, Library, Link2, LoaderCircle, Plus, RefreshCw, Search, Trash2, Unlink2 } from 'lucide-react';
import { HttpError, type ownedApi } from '../services/api';
import type { KomgaConnection, KomgaReading, MangaProvider, MangaSearchGroup, MangaWatch } from '../types';
import { exactTime, relativeTime, safeLink, shortDate } from '../lib/format';
import { groupManga, mangaGroupKey } from '../lib/tracking';
import Dialog from './Dialog';
import KomgaDialog from './KomgaDialog';
import type { Mutate } from './WatchDialog';

const providerName: Record<MangaProvider, string> = {
  mangaup: 'Manga UP!', comikey: 'Comikey', weebcentral: 'WeebCentral', mangadex: 'MangaDex', mangaupdates: 'MangaUpdates',
};
const providerDetails: Partial<Record<MangaProvider, string>> = {
  mangaup: 'Square Enix · Edición en inglés', comikey: 'Edición con licencia en inglés', mangadex: 'Capítulos en inglés',
};
const providerBadge: Partial<Record<MangaProvider, string>> = {
  mangaup: 'Editorial', comikey: 'Con licencia',
};
const followKey = (provider: MangaProvider, sourceId: string) => `${provider}:${sourceId}`;

function Cover({ url, client }: { url: string | null; client: MangaProps['client'] }) {
  const [image, setImage] = useState<{ path: string; objectUrl: string } | null>(null);
  const anchor = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!url) return;
    const request = new AbortController();
    let objectUrl: string | undefined;
    let observer: IntersectionObserver | undefined;
    const load = () => {
      observer?.disconnect();
      void client.mangaCover(url, request.signal).then(blob => {
        if (request.signal.aborted || !blob.type.startsWith('image/')) return;
        objectUrl = URL.createObjectURL(blob);
        setImage({ path: url, objectUrl });
      }).catch(() => { /* Keep the fallback icon. */ });
    };
    if ('IntersectionObserver' in window && anchor.current) {
      observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) load(); });
      observer.observe(anchor.current);
    } else load();
    return () => {
      observer?.disconnect();
      request.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, client]);
  return <span ref={anchor} className="manga-cover" aria-hidden="true"><BookOpen size={19} />
    {image && image.path === url && <img src={image.objectUrl} width={64} height={96} alt="" onError={() => setImage(null)} />}
  </span>;
}

function KomgaHolding({ reading }: { reading: KomgaReading }) {
  const label = reading.latestLabel === 'Último libro' ? reading.latestBookTitle : reading.latestLabel;
  return <span className="komga-holding" title={reading.lastSuccessAt ? exactTime(reading.lastSuccessAt) : undefined}>
    <Library size={15} aria-hidden="true" /><span>En Komga: <strong>{label ?? (reading.lastSuccessAt ? 'Sin libros listos' : 'Pendiente de comprobar')}</strong>
      {label && reading.error && ' · Lectura guardada'}</span>
  </span>;
}

interface MangaProps {
  watches?: MangaWatch[];
  focusWatchId?: string | null;
  komga?: KomgaConnection | null;
  pollingEnabled: boolean;
  disabled: boolean;
  client: ReturnType<typeof ownedApi>;
  mutate: Mutate;
  onSessionLost: () => void;
}

export default function Manga({ watches, focusWatchId, komga, pollingEnabled, disabled, client, mutate, onSessionLost }: MangaProps) {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState<{ title: string; groups: MangaSearchGroup[] } | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [remove, setRemove] = useState<MangaWatch | null>(null);
  const [linkWatchId, setLinkWatchId] = useState<string | null>(null);
  const [selectedLinks, setSelectedLinks] = useState<Set<string>>(new Set());
  const [komgaTarget, setKomgaTarget] = useState<{ watchId: string; title: string } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const focusedWatch = useRef<string | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!focusWatchId || !watches?.some(watch => watch.id === focusWatchId) || focusedWatch.current === focusWatchId) return;
    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(`manga-watch-${focusWatchId}`);
      if (!target) return;
      focusedWatch.current = focusWatchId;
      target.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      target.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusWatchId, watches]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const title = query.trim();
    if (disabled || title.length < 2) return;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setSearching(true);
    setSearch(null);
    setSearchError(null);
    try {
      const groups = await client.searchManga(title, abort.signal);
      if (!abort.signal.aborted) setSearch({ title, groups });
    } catch (reason) {
      if (abort.signal.aborted) return;
      if (reason instanceof HttpError && [401, 403].includes(reason.status)) onSessionLost();
      else setSearchError(reason instanceof Error ? reason.message : 'No se pudo buscar el manga.');
    } finally { if (!abort.signal.aborted) setSearching(false); }
  }

  async function run(key: string, action: () => Promise<unknown>, message: string) {
    setPending(previous => new Set(previous).add(key));
    setActionError(null);
    try { await mutate(action, message); return true; }
    catch (reason) { setActionError(reason instanceof Error ? reason.message : 'No se pudo guardar el cambio.'); return false; }
    finally {
      setPending(previous => {
        const remaining = new Set(previous);
        remaining.delete(key);
        return remaining;
      });
    }
  }

  if (!watches) return <div className="panel manga-empty">El servidor no ha proporcionado el seguimiento de manga.</div>;
  const series = groupManga(watches);
  const followed = new Set(watches.map(watch => followKey(watch.provider, watch.sourceId)));
  const resultsCount = search?.groups.reduce((total, group) => total + group.results.length, 0) ?? 0;
  const working = remove !== null && pending.has(remove.id);
  const linkWatch = watches.find(watch => watch.id === linkWatchId);
  const linkGroup = linkWatch && series.find(group => group.key === mangaGroupKey(linkWatch));
  const linkChoices = linkGroup ? series.filter(group => group.key !== linkGroup.key) : [];
  const chosenSourceIds = linkChoices.filter(group => selectedLinks.has(group.key)).map(group => group.reference.id);
  const linking = !!linkWatch && pending.has(linkWatch.id);

  function openLink(watch: MangaWatch) {
    setActionError(null);
    setSelectedLinks(new Set());
    setLinkWatchId(watch.id);
  }

  function closeLink() {
    setActionError(null);
    setLinkWatchId(null);
  }

  function komgaActions(watch: MangaWatch, title = watch.title) {
    if (!komga?.connected) return null;
    const key = `komga:${watch.id}`;
    const busy = pending.has(key);
    if (!watch.komga) return <button className="text-button" type="button" disabled={disabled || busy}
      onClick={() => setKomgaTarget({ watchId: watch.id, title })}><Library size={16} />Vincular con Komga</button>;
    return <>
      <button className="text-button" type="button" disabled={disabled || busy} onClick={() =>
        void run(key, () => client.refreshKomga(watch.id), 'Consulta de Komga completada.')}
      ><RefreshCw size={15} className={busy ? 'spinning' : undefined} />Comprobar Komga</button>
      <button className="icon-button" type="button" title="Desvincular de Komga" aria-label={`Desvincular ${title} de Komga`}
        disabled={disabled || busy} onClick={() => void run(key, () => client.unlinkKomga(watch.id), 'Serie desvinculada de Komga.')}
      ><Unlink2 size={16} /></button>
    </>;
  }

  function watchRow(watch: MangaWatch, inGroup: boolean) {
    const chapter = watch.latestChapter;
    const chapterLink = safeLink(chapter?.url);
    const busy = pending.has(watch.id);
    const provider = providerName[watch.provider];
    return <li id={`manga-watch-${watch.id}`} tabIndex={focusWatchId === watch.id ? -1 : undefined} aria-current={focusWatchId === watch.id ? 'location' : undefined}
      className={`manga-watch${watch.hasNewChapter ? ' has-new' : ''}`} key={watch.id}>
      <div className="manga-watch-title">
        {!inGroup && <Cover url={watch.coverUrl} client={client} />}
        <div><h3><a href={safeLink(watch.sourceUrl)} target="_blank" rel="noreferrer">{inGroup ? provider : watch.title}<ArrowUpRight size={13} aria-hidden="true" /></a></h3>
          {inGroup ? providerDetails[watch.provider] && <p>{providerDetails[watch.provider]}</p> :
            <p>{provider}{providerDetails[watch.provider] && ` · ${providerDetails[watch.provider]}`}</p>}
        </div>
      </div>
      <div className="manga-chapter">
        <span className="manga-caption">Última publicación</span>
        {chapterLink ? <a href={chapterLink} target="_blank" rel="noreferrer">{chapter?.label}<ArrowUpRight size={13} aria-hidden="true" /></a> : <strong>{chapter?.label ?? 'Sin capítulos publicados en esta fuente'}</strong>}
        {chapter?.publishedAt && <time dateTime={chapter.publishedAt}>{shortDate(chapter.publishedAt)}</time>}
        {!inGroup && watch.komga && <KomgaHolding reading={watch.komga} />}
      </div>
      <div className="manga-watch-state">
        {watch.hasNewChapter && <span className="badge success">Nuevo capítulo</span>}
        <span title={exactTime(watch.lastAttemptAt)}>{watch.error ? 'Último intento' : 'Comprobado'}: {relativeTime(watch.lastAttemptAt).toLowerCase()}</span>
      </div>
      <div className="manga-watch-actions">
        {!inGroup && komgaActions(watch)}
        {watch.hasNewChapter && chapter && <button className="text-button" type="button" disabled={disabled || busy}
          onClick={() => void run(watch.id, () => client.seeMangaChapter(watch.id, chapter.key), 'Capítulo marcado como visto.')}>Marcar visto</button>}
        <button className="button secondary" type="button" disabled={disabled || busy}
          aria-label={`Comprobar ${watch.title} en ${provider}`}
          onClick={() => void run(watch.id, () => client.refreshManga(watch.id), 'Comprobación de manga completada.')}>
          <RefreshCw size={15} className={busy && !remove ? 'spinning' : undefined} />Comprobar
        </button>
        {inGroup ? <button className="icon-button" type="button" disabled={disabled || busy} title="Separar de la ficha"
          aria-label={`Separar ${provider} de la ficha de ${watch.title}`}
          onClick={() => void run(watch.id, () => client.unlinkMangaSource(watch.id), 'Fuente separada de la ficha.')}><Unlink2 size={17} /></button> :
          series.length > 1 && <button className="icon-button" type="button" disabled={disabled || busy} title="Vincular fuentes"
            aria-label={`Vincular fuentes de ${watch.title} en ${provider}`} onClick={() => openLink(watch)}><Link2 size={17} /></button>}
        <button className="icon-button delete-button" type="button" disabled={disabled || busy}
          aria-label={`Dejar de seguir ${watch.title} en ${provider}`} onClick={() => { setActionError(null); setRemove(watch); }}><Trash2 size={17} /></button>
      </div>
      {watch.error && <p className="manga-watch-error">{watch.error}</p>}
      {!inGroup && watch.komga?.error && <p className="manga-watch-error">{watch.komga.error}</p>}
    </li>;
  }

  return <div className="manga-page">
    {!komga?.connected && <div className="offline-notice"><Library size={16} aria-hidden="true" /><span>Para comparar con tu biblioteca, <Link to="/seguimiento?view=settings&tab=integrations">{komga?.origin ? 'conecta Komga' : 'configura Komga'}</Link>.</span></div>}
    <form className="manga-search" role="search" aria-label="Buscar manga" onSubmit={submit}>
      <label className="search-input"><Search size={17} aria-hidden="true" /><span className="sr-only">Título del manga o enlace de Manga UP!</span>
        <input type="search" placeholder="Título del manga o enlace de Manga UP!" value={query} minLength={2} maxLength={150} onChange={event => setQuery(event.target.value)} />
      </label>
      <button className="button primary" type="submit" disabled={disabled || searching || query.trim().length < 2}>
        {searching ? <><LoaderCircle size={16} className="spinning" />Buscando…</> : 'Buscar'}
      </button>
    </form>
    <p className="sr-only" role="status">{searching ? 'Consultando las fuentes.' : search ? `${resultsCount} resultados mostrados.` : ''}</p>
    {searchError && <p className="form-error" role="alert">{searchError}</p>}
    {actionError && !remove && !linkGroup && <p className="form-error" role="alert">{actionError}</p>}

    {search && <section className="manga-search-results" aria-labelledby="manga-results-title">
      <h2 id="manga-results-title">Resultados <span>«{search.title}»</span></h2>
      <div className="manga-source-grid">
        {search.groups.map(group => <section key={group.provider} className="panel manga-source" aria-label={providerName[group.provider]}>
          <div className="section-bar"><h3>{providerName[group.provider]}{providerBadge[group.provider] && <span className="badge success">{providerBadge[group.provider]}</span>}</h3>
            {group.error ? <span className="badge amber">No disponible</span> : <span className="counter">{group.results.length}</span>}
          </div>
          {group.error ? <p className="manga-empty">{group.error}</p> : group.results.length === 0 ? <p className="manga-empty">
            {group.provider === 'mangaup' ? 'Pega el enlace de Manga UP! si no encuentras la ficha de la editorial.' : 'Sin coincidencias.'}
          </p> :
            <ul className="manga-list">{group.results.map(result => {
              const key = followKey(group.provider, result.sourceId);
              const alreadyFollowed = followed.has(key);
              return <li className="manga-result" key={key}>
                <Cover url={result.coverUrl} client={client} />
                <div className="manga-result-body">
                  <h4><a href={safeLink(result.sourceUrl)} target="_blank" rel="noreferrer">{result.title}<ArrowUpRight size={13} aria-hidden="true" /></a></h4>
                  {result.alternateTitles.length > 0 && <p className="manga-aliases">{result.alternateTitles.slice(0, 2).join(' · ')}</p>}
                  <button className={`button secondary manga-follow${alreadyFollowed ? ' followed' : ''}`} type="button"
                    aria-label={`${alreadyFollowed ? 'Siguiendo' : 'Seguir'} ${result.title} en ${providerName[group.provider]}`}
                    aria-disabled={alreadyFollowed || undefined} disabled={disabled || pending.has(key)}
                    onClick={() => { if (!alreadyFollowed) void run(key, () => client.followManga(group.provider, result.sourceId), 'Serie añadida a tus seguimientos.'); }}>
                    {pending.has(key) ? <LoaderCircle size={15} className="spinning" /> : alreadyFollowed ? <Check size={15} /> : <Plus size={15} />}
                    {pending.has(key) ? 'Añadiendo…' : alreadyFollowed ? 'Siguiendo' : 'Seguir'}
                  </button>
                </div>
              </li>;
            })}</ul>}
        </section>)}
      </div>
    </section>}

    <section className="panel" aria-labelledby="manga-watches-title">
      <div className="section-bar"><h2 id="manga-watches-title">Series que sigues <span className="counter">{series.length}</span></h2>
        {series.length > 0 && <span className="tracking-polling">{pollingEnabled ? 'Comprobación automática' : 'Comprobación manual'}</span>}
      </div>
      {series.length === 0 ? <p className="manga-empty">Sigue una serie desde los resultados para ver aquí sus capítulos nuevos.</p> :
        <ul className="manga-list manga-follows">{series.map(group => {
          if (group.watches.length === 1) return watchRow(group.reference, false);
          const updated = group.watches.some(watch => watch.hasNewChapter);
          return <li className="manga-series-group" key={group.key}>
            <details>
              <summary className={`manga-series-summary${updated ? ' has-new' : ''}`}>
                <span className="manga-watch-title"><Cover url={group.coverUrl} client={client} /><strong>{group.title}</strong></span>
                <span className="manga-chapter">
                  <span className="manga-caption">{group.reference.error ? 'Última lectura de' : 'Última publicación en'} {providerName[group.reference.provider]}</span>
                  <strong>{group.reference.latestChapter?.label ?? 'Sin capítulos publicados'}</strong>
                  {group.reference.komga && <KomgaHolding reading={group.reference.komga} />}
                </span>
                <span className="manga-series-state">{updated && <span className="badge success">Nuevo capítulo</span>}
                  <span className="counter">{group.watches.length} fuentes</span><ChevronDown size={16} aria-hidden="true" />
                </span>
              </summary>
              {(series.length > 1 || komga?.connected) && <div className="manga-series-tools">
                {series.length > 1 && <button className="text-button" type="button" disabled={disabled || pending.has(group.reference.id)}
                  aria-label={`Vincular fuentes de ${group.title}`} onClick={() => openLink(group.reference)}><Link2 size={16} />Vincular otras fuentes</button>}
                {komgaActions(group.reference, group.title)}
              </div>}
              {group.reference.komga?.error && <p className="manga-watch-error">{group.reference.komga.error}</p>}
              <ul className="manga-list manga-group-sources">{group.watches.map(watch => watchRow(watch, true))}</ul>
            </details>
          </li>;
        })}</ul>}
    </section>

    {komga?.connected && komgaTarget && <KomgaDialog watchId={komgaTarget.watchId} mangaTitle={komgaTarget.title} client={client} mutate={mutate}
      onClose={() => setKomgaTarget(null)} onSessionLost={onSessionLost} />}

    {linkGroup && linkWatch && <Dialog title="Vincular fuentes" busy={linking} onClose={closeLink}>
      <div className="dialog-body">
        <p className="form-intro">Añade a <strong>{linkGroup.title}</strong> otras fuentes que ya sigues.</p>
        <fieldset className="manga-link-choices" disabled={linking}>
          <legend className="sr-only">Fuentes disponibles</legend>
          {linkChoices.length === 0 ? <p className="form-intro">No hay otras fuentes guardadas. Puedes seguirlas desde el buscador.</p> : linkChoices.map(group =>
            <label className="manga-link-choice" key={group.key}>
              <input type="checkbox" checked={selectedLinks.has(group.key)} onChange={event => {
                const checked = event.target.checked;
                setSelectedLinks(previous => {
                  const next = new Set(previous);
                  if (checked) next.add(group.key); else next.delete(group.key);
                  return next;
                });
              }} />
              <span><strong>{group.title}</strong><small>{group.watches.map(watch => providerName[watch.provider]).join(' · ')}</small></span>
            </label>)}
        </fieldset>
        {actionError && <p className="form-error" role="alert">{actionError}</p>}
      </div>
      <div className="dialog-actions">
        <button className="button secondary" type="button" disabled={linking} onClick={closeLink}>Cancelar</button>
        <button className="button primary" type="button" disabled={disabled || linking || chosenSourceIds.length === 0}
          onClick={async () => { if (await run(linkWatch.id, () => client.linkMangaSources(linkWatch.id, chosenSourceIds), 'Fuentes vinculadas en una ficha.')) closeLink(); }}>
          {linking ? 'Vinculando…' : 'Vincular fuentes'}
        </button>
      </div>
    </Dialog>}

    {remove && <Dialog title="Dejar de seguir" busy={working} onClose={() => { setActionError(null); setRemove(null); }}>
      <div className="dialog-body">
        <p className="form-intro">¿Dejar de seguir <strong>{remove.title}</strong> en {providerName[remove.provider]}?</p>
        {actionError && <p className="form-error" role="alert">{actionError}</p>}
      </div>
      <div className="dialog-actions">
        <button className="button secondary" type="button" disabled={working} onClick={() => { setActionError(null); setRemove(null); }}>Cancelar</button>
        <button className="button danger" type="button" disabled={disabled || working}
          onClick={async () => { if (await run(remove.id, () => client.unfollowManga(remove.id), 'Seguimiento eliminado.')) setRemove(null); }}>
          {working ? 'Eliminando…' : 'Dejar de seguir'}
        </button>
      </div>
    </Dialog>}
  </div>;
}
