import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowUpRight, BookOpen, Check, FileUp, Gamepad2, GitBranch, LayoutDashboard, LoaderCircle, Monitor, PanelsTopLeft, Plus,
  RefreshCw, Settings2, Target, Unplug, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ModuleHeader } from '@/components/Shared';
import { useAppSelector } from '@/store/hooks';
import { selectCurrentUser } from '@/store/features/auth/selector';
import { ownedApi, HttpError } from './services/api';
import { clearCache } from './services/dashboard';
import type { Dashboard, RefreshResult, SoftwareWatch, User } from './types';
import useDashboard from './hooks/useDashboard';
import { groupGames, groupManga, hasSoftwareUpdate, onSale, sourceLabel } from './lib/tracking';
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
  { id: 'overview', label: 'Resumen', icon: LayoutDashboard },
  { id: 'manga', label: 'Manga', icon: BookOpen },
  { id: 'versions', label: 'Versiones', icon: GitBranch },
  { id: 'prices', label: 'Precios', icon: Gamepad2 },
  { id: 'widget', label: 'Widget', icon: PanelsTopLeft },
  { id: 'settings', label: 'Configuración', icon: Settings2 },
] as const;
type View = typeof navigation[number]['id'] | 'import';
const titles: Record<View, string> = { overview: 'Resumen', versions: 'Versiones', prices: 'Precios de juegos', manga: 'Manga', widget: 'Widget', settings: 'Configuración', import: 'Importar datos' };
const descriptions: Record<View, string> = {
  overview: 'Capítulos, versiones y precios que merecen una revisión.',
  manga: 'Compara las publicaciones de tus fuentes con tu biblioteca de Komga.',
  versions: 'Compara lo que tienes instalado con la última versión publicada.',
  prices: 'Compara Steam y AllKeyShop por juego, con metas e historial por fuente.',
  widget: 'Una vista compacta de los avisos que has elegido.',
  settings: 'Ajusta los avisos, la configuración portátil y el acceso a Komga.',
  import: 'Revisa una copia de Watchboard antes de añadir sus datos a Household.',
};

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
  const [selectedPrice, setSelectedPrice] = useState<string | null>(null);
  const [quickLink, setQuickLink] = useState('');
  const data = sessionLost ? null : board.load?.data;
  const online = !sessionLost && board.load?.mode === 'panel';

  useEffect(() => { window.scrollTo(0, 0); }, [view]);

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
      const { value } = await board.mutate(() => client.refresh({ force: true, scope: view === 'prices' ? 'prices' : view === 'versions' ? 'versions' : 'all' }));
      const result = value as RefreshResult;
      setToast(result.checked === 0 ? 'Sin cambios nuevos.' : `${result.succeeded}/${result.checked} fuentes comprobadas.`);
    } catch (reason) {
      if (reason instanceof HttpError && reason.status === 409) setToast('Ya se están comprobando las fuentes.');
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
  function selectPrice(id: string) { setSelectedPrice(id); if (view === 'overview') navigate('prices'); }
  function addFromLink(event: FormEvent) { event.preventDefault(); setModal({ kind: 'game', link: quickLink.trim() }); }

  const updates = data?.software.filter(hasSoftwareUpdate) ?? [];
  const priceNotices = (data?.games ?? []).filter(game => game.targetReached || onSale(game))
    .sort((a, b) => Number(b.targetReached) - Number(a.targetReached));
  const mangaGroups = groupManga(data?.manga ?? []);
  const newChapters = mangaGroups.flatMap(group => {
    const watch = group.watches.find(item => item.hasNewChapter);
    return watch ? [{ group, watch }] : [];
  });
  const priceProps = data ? { games: data.games, disabled: !online, openModal: setModal, asOf: data.generatedAt,
    selectedId: selectedPrice, onSelect: selectPrice, onInclude: (game: Dashboard['games'][number], value: boolean) => include('game', game.id, value) } : null;

  return <section className="tracking-module page-stack" lang="es">
    <ModuleHeader title={view === 'overview' ? 'Seguimiento' : titles[view]} eyebrow={view !== 'overview' ? <Link className="tracking-parent" to="/seguimiento">Seguimiento</Link> : undefined} description={descriptions[view]} actions={<>
      {user.isAdmin && (view === 'overview' || view === 'settings') && <Link className="button secondary" to="?view=import"><FileUp size={17} />Importar datos</Link>}
      {view === 'versions' && user.isAdmin && data?.localDetectionEnabled && <button className="button secondary" onClick={() => void detectHost()} disabled={!online || detecting} title={`Detectar en ${data.host}`}>{detecting ? <LoaderCircle size={17} className="spinning" /> : <Monitor size={17} />}Detectar equipo</button>}
      {view === 'versions' && <button className="button primary" disabled={!online} onClick={() => setModal({ kind: 'software' })}><Plus size={17} />Añadir versión</button>}
      {['overview', 'versions', 'prices'].includes(view) && <button className="button secondary" onClick={() => online ? void checkSources() : void board.read()} disabled={checking}>{checking ? <LoaderCircle size={17} className="spinning" /> : <RefreshCw size={17} />}Actualizar</button>}
      {view === 'widget' && <button className="button secondary" onClick={() => navigate('settings')}><Settings2 size={17} />Configurar</button>}
    </>} />
    <nav className="tracking-navigation" aria-label="Secciones de Seguimiento">{navigation.map(item =>
      <Link key={item.id} to={item.id === 'overview' ? '/seguimiento' : `?view=${item.id}`} aria-current={view === item.id ? 'page' : undefined}>
        <item.icon size={17} aria-hidden="true" />{item.label}
        {item.id === 'manga' && newChapters.length > 0 && <span className="tracking-count" aria-label={`${newChapters.length} con novedades`}>{newChapters.length}</span>}
      </Link>)}</nav>
    <div>
      {view === 'import' && (user.isAdmin ? <BackupRestore client={client} destination={user.displayName || user.username} onImported={() => { clearCache(user.id); void board.read(false); }} />
        : <p className="panel manga-empty">Un administrador puede importar copias completas de Watchboard. <Link to="?view=settings&tab=configuration">Importar configuración JSON</Link></p>)}
      {view !== 'import' && (board.error || actionError) && <div className="banner error-banner" role="alert"><span>{actionError ?? board.error}</span><button className="icon-button" aria-label="Cerrar error" onClick={() => { setActionError(null); board.dismissError(); }}><X size={17} /></button></div>}
      {view !== 'import' && data && !online && <div className="offline-notice" role="status"><Unplug size={16} /><span>Datos guardados. Las metas no se confirman con precios antiguos.</span></div>}
      {view !== 'import' && !data && (board.error || sessionLost
        ? <div className="panel startup-state"><p>{sessionLost ? 'Household no pudo validar esta sesión.' : 'No se pudieron cargar los seguimientos.'}</p><button className="button secondary" onClick={() => { setSessionLost(false); void board.read(); }}>Reintentar</button></div>
        : <div className="panel startup-state" role="status"><LoaderCircle size={24} className="spinning" /><p>Cargando seguimientos…</p></div>)}
      {data && view === 'overview' && <div className="tracking-overview">
        <section className="panel tracking-notices" aria-label="Novedades de seguimiento">
          <div className="section-bar"><h2>Para revisar</h2><span className="counter">{updates.length + priceNotices.length + newChapters.length} avisos</span></div>
          {updates.length + priceNotices.length + newChapters.length === 0 && <p className="manga-empty">No hay novedades confirmadas. Puedes revisar tus fuentes en cada sección.</p>}
          <ul>
            {newChapters.slice(0, 4).map(({ group, watch }) => <li key={group.key}><Link to="?view=manga"><BookOpen size={19} /><span><strong>{group.title}</strong><small>Capítulo nuevo</small></span><b>{watch.latestChapter?.label}</b></Link></li>)}
            {updates.slice(0, 5).map(watch => <li key={watch.id}><button type="button" onClick={() => setUpdateGuide(watch)}><GitBranch size={19} /><span><strong>{watch.name}</strong><small>{watch.locationName ?? 'Actualización de versión'}</small></span><b>{watch.installedVersion} → {watch.latestVersion}</b></button></li>)}
            {priceNotices.slice(0, 5).map(game => <li key={game.id}><button type="button" onClick={() => selectPrice(game.id)}><Target size={19} /><span><strong>{game.name}</strong><small>{sourceLabel(game)} · {game.targetReached ? 'Meta alcanzada' : 'En rebaja'}</small></span><b>{money(game.current?.priceCents)}</b></button></li>)}
          </ul>
        </section>
        <section className="panel tracking-inventory" aria-label="Tus fuentes">
          <div className="section-bar"><h2>Tus seguimientos</h2></div>
          {[
            { view: 'manga', icon: BookOpen, label: 'Series de manga', value: mangaGroups.length },
            { view: 'versions', icon: GitBranch, label: 'Versiones', value: data.software.length },
            { view: 'prices', icon: Gamepad2, label: 'Juegos con precios', value: groupGames(data.games).length },
          ].map(item => <Link key={item.view} to={`?view=${item.view}`}><item.icon size={19} /><span>{item.label}</span><strong>{item.value}</strong><ArrowUpRight size={15} /></Link>)}
          <p>Última lectura de Seguimiento <time dateTime={data.generatedAt}>{new Intl.DateTimeFormat('es', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(data.generatedAt))}</time></p>
        </section>
      </div>}
      {data && view === 'versions' && <Versions software={data.software} locations={data.locations} disabled={!online} openModal={setModal} onUpdate={setUpdateGuide} onInclude={(watch, value) => include('software', watch.id, value)} />}
      {data && view === 'prices' && <>
        <form className="quick-add" onSubmit={addFromLink}>
          <label><span className="sr-only">Enlace para añadir un juego</span><input value={quickLink} onChange={event => setQuickLink(event.target.value)} placeholder="Pega un enlace de AllKeyShop o Steam" inputMode="url" maxLength={500} autoCapitalize="off" /></label>
          <button className="button primary" disabled={!online}><Plus size={17} />Añadir juego</button>
        </form>
        {priceProps && <Prices {...priceProps} />}
      </>}
      {data && view === 'manga' && <Manga watches={data.manga} komga={data.komga} pollingEnabled={data.pollingEnabled} disabled={!online} client={client} mutate={mutate}
        onSessionLost={() => { clearCache(user.id); setSessionLost(true); }} />}
      {data && view === 'settings' && <Settings data={data} disabled={!online} mutate={mutate} openWidget={() => navigate('widget')} />}
      {data && view === 'widget' && <WidgetView data={data} />}
    </div>
    {toast && <div className="toast" role="status"><Check size={18} /><span>{toast}</span><button className="icon-button" aria-label="Cerrar aviso" onClick={() => setToast(null)}><X size={16} /></button></div>}
    {modal && data && <WatchDialog key={modal.kind + ('watch' in modal ? modal.watch.id : 'game' in modal ? modal.game.id : '')} modal={modal} data={data} onClose={() => setModal(null)} mutate={mutate} />}
    {updateGuide && data && <UpdateGuideDialog key={updateGuide.id} watch={updateGuide} platform={data.platform} isContainer={data.isContainer === true} onClose={() => setUpdateGuide(null)} />}
  </section>;
}
