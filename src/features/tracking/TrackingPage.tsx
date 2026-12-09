import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, BookOpen, Check, FileUp, Gamepad2, GitBranch, LoaderCircle, Monitor, Plus,
  RefreshCw, Settings2, Target, Unplug, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAppSelector } from '@/store/hooks';
import { selectCurrentUser } from '@/store/features/auth/selector';
import { ownedApi, HttpError } from './services/api';
import { clearCache } from './services/dashboard';
import type { Dashboard, SoftwareWatch, User } from './types';
import useDashboard from './hooks/useDashboard';
import { groupGames, groupManga, hasSoftwareUpdate, onSale, recommendedWatch, sourceLabel } from './lib/tracking';
import { money } from './lib/format';
import Manga from './components/Manga';
import BackupRestore from './components/BackupRestore';
import Prices from './components/Prices';
import Settings from './components/Settings';
import UpdateGuideDialog from './components/UpdateGuideDialog';
import Versions from './components/Versions';
import WatchDialog, { type Mutate, type WatchModal } from './components/WatchDialog';
import WidgetView from './components/WidgetView';
import './TrackingPage.scss';

const navigation = [
  { id: 'overview', label: 'Resumen' },
  { id: 'manga', label: 'Manga' },
  { id: 'versions', label: 'Versiones' },
  { id: 'prices', label: 'Precios' },
  { id: 'widget', label: 'Widget' },
  { id: 'settings', label: 'Configuración' },
] as const;
type View = typeof navigation[number]['id'] | 'import';
const titles: Record<View, string> = { overview: 'Seguimiento', versions: 'Versiones', prices: 'Precios de juegos', manga: 'Manga', widget: 'Widget', settings: 'Configuración', import: 'Importar datos' };
const descriptions: Record<View, string> = {
  overview: 'Capítulos nuevos, actualizaciones y ofertas entre lo que sigues.',
  manga: 'Consulta los capítulos publicados y los que ya tienes en Komga.',
  versions: 'Consulta qué tienes instalado y qué versión hay disponible.',
  prices: 'Compara fuentes y consulta sus precios guardados.',
  widget: 'Los avisos que elegiste para el widget.',
  settings: 'Elige qué avisos ver, traslada tus seguimientos y conecta Komga.',
  import: 'Revisa el contenido de una copia de Watchboard antes de importarla.',
};
const readingTime = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' });

export const TrackingPage = () => {
  const account = useAppSelector(selectCurrentUser);
  if (!account) return null;
  return <Workspace key={account.userId} user={{ id: account.userId, username: account.userName, displayName: account.userName, isAdmin: account.isAdmin, enabled: true }} />;
};

function Workspace({ user }: { user: User }) {
  const [sessionLost, setSessionLost] = useState(false);
  const board = useDashboard(user, () => setSessionLost(true));
  const client = useMemo(() => ownedApi(user.id), [user.id]);
  const [query, setQuery] = useSearchParams();
  const view = query.get('view') === 'import' ? 'import' : navigation.find(item => item.id === query.get('view'))?.id ?? 'overview';
  const [modal, setModal] = useState<WatchModal | null>(null);
  const [updateGuide, setUpdateGuide] = useState<SoftwareWatch | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [selectedPrice, setSelectedPrice] = useState<string | null>(() => query.get('view') === 'prices' ? query.get('watch') : null);
  const [quickLink, setQuickLink] = useState('');
  const data = sessionLost ? null : board.load?.data;
  const online = !sessionLost && board.load?.mode === 'panel';
  const deepLinkId = query.get('watch');
  const handledDeepLink = useRef<string | null>(null);

  useEffect(() => { window.scrollTo(0, 0); }, [view]);

  useEffect(() => {
    if (!data || !deepLinkId) return;
    const request = `${view}:${deepLinkId}`;
    if (handledDeepLink.current === request) return;
    if (view === 'prices') {
      const game = data.games.find(item => item.id === deepLinkId);
      if (game) setSelectedPrice(game.id);
    } else if (view === 'versions') {
      const watch = data.software.find(item => item.id === deepLinkId);
      if (watch) setUpdateGuide(watch);
    } else if (view !== 'manga' || !data.manga?.some(item => item.id === deepLinkId)) {
      return;
    }
    handledDeepLink.current = request;
  }, [data, deepLinkId, view]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function navigate(next: View) {
    setQuery(next === 'overview' ? {} : { view: next });
  }

  const mutate: Mutate = async (action, message, context, reconcile) => {
    const result = await board.mutate(action, reconcile);
    if (context?.selectCreatedGame && result.value && typeof result.value === 'object' && 'id' in result.value && typeof result.value.id === 'string') {
      setSelectedPrice(result.value.id);
      setQuickLink('');
      navigate('prices');
    }
    if (context?.removeGame === selectedPrice) setSelectedPrice(null);
    setToast(result.reloaded ? message : `${message} Pendiente de recargar la vista.`);
  };

  async function checkSources() {
    setChecking(true);
    setActionError(null);
    try {
      const result = await client.refresh({ force: true, scope: view === 'prices' ? 'prices' : view === 'versions' ? 'versions' : 'all', background: true });
      if ('queued' in result) {
        setToast('Comprobación en segundo plano. Las lecturas se actualizarán aquí.');
      } else {
        void board.read();
        setToast(result.checked === 0 ? 'Sin cambios nuevos.' : `${result.succeeded}/${result.checked} fuentes comprobadas.`);
      }
    } catch (reason) {
      if (reason instanceof HttpError && reason.status === 409) setToast('Ya se están comprobando las fuentes.');
      else if (reason instanceof HttpError && reason.status === 504) {
        setActionError('La comprobación superó el tiempo de espera. Se conservan las lecturas guardadas.');
        void board.read();
      }
      else setActionError(reason instanceof Error ? reason.message : 'No se pudieron comprobar las fuentes.');
    } finally { setChecking(false); }
  }

  async function detectHost() {
    setDetecting(true);
    setActionError(null);
    try {
      const result = await board.mutate(client.detect);
      setToast(`${result.value.succeeded}/${result.value.checked} versiones detectadas.`);
    } catch (reason) { setActionError(reason instanceof Error ? reason.message : 'No se pudo detectar el equipo.'); }
    finally { setDetecting(false); }
  }

  function include(kind: 'software' | 'game', id: string, value: boolean) {
    void mutate(() => kind === 'software' ? client.includeSoftware(id, value) : client.includeGame(id, value), value ? 'Incluido en el widget.' : 'Oculto en el widget.')
      .catch(reason => setActionError(reason instanceof Error ? reason.message : 'No se pudo cambiar el widget.'));
  }
  function selectPrice(id: string | null) {
    setSelectedPrice(id);
    if (view === 'overview' && id) setQuery({ view: 'prices', watch: id });
    else if (view === 'prices') setQuery(id ? { view: 'prices', watch: id } : { view: 'prices' });
  }
  function addFromLink(event: FormEvent) { event.preventDefault(); setModal({ kind: 'game', link: quickLink.trim() }); }

  const updates = data?.software.filter(hasSoftwareUpdate) ?? [];
  const priceGroups = groupGames(data?.games ?? []);
  const priceNotices = priceGroups.flatMap(({ watches }) => {
    const targets = watches.filter(game => game.targetReached);
    const notice = recommendedWatch(targets.length ? targets : watches.filter(onSale));
    return notice ? [notice] : [];
  })
    .sort((a, b) => Number(b.targetReached) - Number(a.targetReached));
  const mangaGroups = groupManga(data?.manga ?? []);
  const newChapters = mangaGroups.flatMap(group => {
    const watch = group.watches.find(item => item.hasNewChapter);
    return watch ? [{ group, watch }] : [];
  });
  const noticeCount = newChapters.length + updates.length + priceNotices.length;
  const priceProps = data ? { games: data.games, disabled: !online, openModal: setModal, asOf: data.generatedAt,
    selectedId: selectedPrice, onSelect: selectPrice, onInclude: (game: Dashboard['games'][number], value: boolean) => include('game', game.id, value) } : null;

  return <section className="tracking-module page-stack" lang="es">
    <header className="tracking-masthead">
      <div className="tracking-heading">
        {view !== 'overview' && <Link className="tracking-parent" to="/seguimiento">Seguimiento</Link>}
        <h1>{titles[view]}</h1>
        <p>{descriptions[view]}</p>
      </div>
      <div className="tracking-actions">
        {user.isAdmin && (view === 'overview' || view === 'settings') && <Link className="button secondary" to="?view=import"><FileUp size={17} aria-hidden="true" />Importar datos</Link>}
        {view === 'versions' && user.isAdmin && data?.localDetectionEnabled && <button className="button secondary" onClick={() => void detectHost()} disabled={!online || detecting} title={`Detectar en ${data.host}`}>{detecting ? <LoaderCircle size={17} className="spinning" aria-hidden="true" /> : <Monitor size={17} aria-hidden="true" />}Detectar equipo</button>}
        {['overview', 'versions', 'prices'].includes(view) && <button className="button secondary" onClick={() => online ? void checkSources() : void board.read()} disabled={checking} aria-busy={checking}>{checking ? <LoaderCircle size={17} className="spinning" aria-hidden="true" /> : <RefreshCw size={17} aria-hidden="true" />}{checking ? 'Comprobando…' : online ? 'Comprobar fuentes' : 'Recargar'}</button>}
        {view === 'versions' && <button className="button primary" disabled={!online} onClick={() => setModal({ kind: 'software' })}><Plus size={17} aria-hidden="true" />Añadir versión</button>}
        {view === 'widget' && <Link className="button secondary" to="?view=settings"><Settings2 size={17} aria-hidden="true" />Ajustes del widget</Link>}
      </div>
    </header>
    <nav className="tracking-navigation" aria-label="Secciones de Seguimiento">{navigation.map(item =>
      <Link key={item.id} to={item.id === 'overview' ? '/seguimiento' : `?view=${item.id}`} aria-current={view === item.id ? 'page' : undefined}>
        {item.label}{item.id === 'manga' && newChapters.length > 0 && <span className="tracking-count" aria-label={`${newChapters.length} con novedades`}>{newChapters.length}</span>}
      </Link>)}</nav>
    <div className="tracking-content">
      {view === 'import' && (user.isAdmin ? <BackupRestore client={client} destination={user.displayName || user.username} onImported={() => { clearCache(user.id); void board.read(false); }} />
        : <p className="panel manga-empty">Un administrador puede importar copias completas de Watchboard. <Link to="?view=settings&tab=configuration">Importar configuración JSON</Link></p>)}
      {view !== 'import' && (board.error || actionError) && <div className="banner error-banner" role="alert"><span>{actionError ?? board.error}</span><button className="icon-button" aria-label="Cerrar error" onClick={() => { setActionError(null); board.dismissError(); }}><X size={17} /></button></div>}
      {view !== 'import' && data && !online && <div className="offline-notice" role="status"><Unplug size={16} /><span>Datos guardados. Las metas no se confirman con precios antiguos.</span></div>}
      {view !== 'import' && !data && (board.error || sessionLost
        ? <div className="panel startup-state"><p>{sessionLost ? 'Household no pudo validar esta sesión.' : 'No se pudieron cargar los seguimientos.'}</p><button className="button secondary" onClick={() => { setSessionLost(false); void board.read(); }}>Reintentar</button></div>
        : <div className="panel startup-state" role="status"><LoaderCircle size={24} className="spinning" /><p>Cargando seguimientos…</p></div>)}
      {data && view === 'overview' && <div className="tracking-overview">
        <section className="tracking-notices" aria-labelledby="tracking-notices-title">
          <div className="tracking-section-heading"><h2 id="tracking-notices-title">Para revisar</h2><span>{noticeCount} {noticeCount === 1 ? 'aviso' : 'avisos'}</span></div>
          {noticeCount === 0 && <p className="tracking-overview-empty">No hay novedades confirmadas en tus fuentes.</p>}
          {newChapters.length > 0 && <section className="tracking-notice-group" aria-labelledby="tracking-notice-manga">
            <h3 id="tracking-notice-manga"><BookOpen size={16} aria-hidden="true" />Capítulos nuevos</h3>
            <ul>{newChapters.slice(0, 4).map(({ group, watch }) => <li key={group.key}><Link to="?view=manga"><strong>{group.title}</strong><b>{watch.latestChapter?.label}</b><ArrowRight size={16} aria-hidden="true" /></Link></li>)}</ul>
            {newChapters.length > 4 && <Link className="text-button" to="?view=manga">Ver todas las series</Link>}
          </section>}
          {updates.length > 0 && <section className="tracking-notice-group" aria-labelledby="tracking-notice-versions">
            <h3 id="tracking-notice-versions"><GitBranch size={16} aria-hidden="true" />Versiones nuevas</h3>
            <ul>{updates.slice(0, 5).map(watch => <li key={watch.id}><button type="button" onClick={() => setUpdateGuide(watch)}><span><strong>{watch.name}</strong>{watch.locationName && <small>{watch.locationName}</small>}</span><b>{watch.installedVersion} → {watch.latestVersion}</b><ArrowRight size={16} aria-hidden="true" /></button></li>)}</ul>
            {updates.length > 5 && <Link className="text-button" to="?view=versions">Ver todas las versiones</Link>}
          </section>}
          {priceNotices.length > 0 && <section className="tracking-notice-group" aria-labelledby="tracking-notice-prices">
            <h3 id="tracking-notice-prices"><Target size={16} aria-hidden="true" />Ofertas y objetivos</h3>
            <ul>{priceNotices.slice(0, 5).map(game => <li key={game.id}><button type="button" onClick={() => selectPrice(game.id)}><span><strong>{game.name}</strong><small>{sourceLabel(game)} · {game.targetReached ? 'Objetivo alcanzado' : 'En rebaja'}</small></span><b className={game.targetReached ? 'tracking-notice-goal' : undefined}>{money(game.current?.priceCents)}</b><ArrowRight size={16} aria-hidden="true" /></button></li>)}</ul>
            {priceNotices.length > 5 && <Link className="text-button" to="?view=prices">Ver todos los precios</Link>}
          </section>}
        </section>
        <aside className="tracking-inventory" aria-labelledby="tracking-inventory-title">
          <h2 id="tracking-inventory-title">Tus seguimientos</h2>
          {[
            { view: 'manga', icon: BookOpen, label: 'Series de manga', value: mangaGroups.length },
            { view: 'versions', icon: GitBranch, label: 'Versiones', value: data.software.length },
            { view: 'prices', icon: Gamepad2, label: 'Juegos con precios', value: priceGroups.length },
          ].map(item => <Link key={item.view} to={`?view=${item.view}`}><item.icon size={17} aria-hidden="true" /><span>{item.label}</span><strong>{item.value}</strong><ArrowRight size={15} aria-hidden="true" /></Link>)}
          <p>Lectura del panel <time dateTime={data.generatedAt}>{readingTime.format(new Date(data.generatedAt))}</time></p>
        </aside>
      </div>}
      {data && view === 'versions' && <Versions software={data.software} locations={data.locations} disabled={!online} openModal={setModal} onUpdate={setUpdateGuide} onInclude={(watch, value) => include('software', watch.id, value)} />}
      {data && view === 'prices' && <>
        <form className="quick-add" onSubmit={addFromLink}>
          <label><span className="sr-only">Enlace de Steam o AllKeyShop para añadir un juego</span><input name="sourceUrl" value={quickLink} onChange={event => setQuickLink(event.target.value)} placeholder="Steam o AllKeyShop" inputMode="url" maxLength={500} autoCapitalize="off" /></label>
          <button className="button primary" disabled={!online}><Plus size={17} />Añadir juego</button>
        </form>
        {priceProps && <Prices {...priceProps} />}
      </>}
      {data && view === 'manga' && <Manga watches={data.manga} focusWatchId={deepLinkId} komga={data.komga} pollingEnabled={data.pollingEnabled} disabled={!online} client={client} mutate={mutate}
        onSessionLost={() => { clearCache(user.id); setSessionLost(true); }} />}
      {data && view === 'settings' && <Settings data={data} disabled={!online} mutate={mutate} openWidget={() => navigate('widget')} onConnectionChanged={() => { void board.read(false); }} />}
      {data && view === 'widget' && <WidgetView data={data} />}
    </div>
    {toast && <div className="toast" role="status"><Check size={18} /><span>{toast}</span><button className="icon-button" aria-label="Cerrar aviso" onClick={() => setToast(null)}><X size={16} /></button></div>}
    {modal && data && <WatchDialog key={modal.kind + ('watch' in modal ? modal.watch.id : 'game' in modal ? modal.game.id : '')} modal={modal} data={data} onClose={() => setModal(null)} mutate={mutate} />}
    {updateGuide && data && <UpdateGuideDialog key={updateGuide.id} watch={updateGuide} platform={data.platform} isContainer={data.isContainer === true} onClose={() => {
      setUpdateGuide(null);
      if (view === 'versions' && query.get('watch')) setQuery({ view: 'versions' });
    }} />}
  </section>;
}
