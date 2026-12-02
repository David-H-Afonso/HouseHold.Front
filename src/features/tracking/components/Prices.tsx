import { ArrowLeft, ChevronRight, Search } from 'lucide-react';
import { useRef, useState } from 'react';
import type { GameWatch } from '../types';
import { money } from '../lib/format';
import { freshPrice, groupGames, offerLabel, officialSteamWatch, onSale, recommendedWatch, sourceLabel, type GameGroup } from '../lib/tracking';
import type { WatchModal } from './WatchDialog';
import PriceDetail from './PriceDetail';

interface Props {
  games: GameWatch[]; disabled: boolean; openModal: (modal: WatchModal) => void; asOf: string;
  selectedId: string | null; onSelect: (id: string | null) => void;
  onInclude?: (watch: GameWatch, included: boolean) => void;
}
export default function Prices({ games, disabled, openModal, asOf, selectedId, onSelect, onInclude }: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const listRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const previousRow = useRef<HTMLButtonElement | null>(null);
  const matches = (game: GameWatch) => game.name.toLocaleLowerCase('es').includes(query.toLocaleLowerCase('es')) &&
    (filter === 'all' || filter === 'market' && game.provider === 'allkeyshop' || filter === 'steam' && game.provider === 'steam' || filter === 'target' && game.targetReached || filter === 'sale' && onSale(game));
  const groups = groupGames(games).filter(group => group.watches.some(matches));
  const selectedGroup = groups.find(group => group.watches.some(watch => watch.id === selectedId)) ?? groups[0];
  const recommended = selectedGroup ? recommendedWatch(selectedGroup.watches) : undefined;
  const selected = selectedGroup?.watches.find(watch => watch.id === selectedId) ?? recommended;
  const hasSelection = selected?.id === selectedId;

  function choose(group: GameGroup, trigger: HTMLButtonElement) {
    const watch = recommendedWatch(group.watches);
    if (!watch) return;
    previousRow.current = trigger;
    onSelect(watch.id);
    if (window.matchMedia('(max-width: 1100px)').matches) window.requestAnimationFrame(() => {
      detailRef.current?.focus({ preventScroll: true });
      detailRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }

  function backToList() {
    onSelect(null);
    window.requestAnimationFrame(() => {
      const row = previousRow.current?.isConnected ? previousRow.current : listRef.current?.querySelector<HTMLButtonElement>('.game-name-button');
      row?.focus({ preventScroll: true });
      (row ?? listRef.current)?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    });
  }

  return <div className="prices-content prices-layout" data-detail-selected={hasSelection}>
    <section ref={listRef} className="panel price-watchlist" aria-label="Juegos en seguimiento">
      <div className="section-bar"><h2>Juegos en seguimiento</h2><span className="counter" aria-live="polite">{groups.length}</span></div>
      <div className="list-toolbar"><label className="search-input"><Search size={17} /><span className="sr-only">Buscar juegos</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar juego" /></label>
        <label><span className="sr-only">Filtrar precios</span><select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">Todos los juegos</option><option value="market">Con AllKeyShop</option><option value="steam">Con Steam oficial</option><option value="target">Objetivo alcanzado</option><option value="sale">Steam en rebaja</option></select></label></div>
      {groups.map(group => {
        const best = recommendedWatch(group.watches)!;
        const steam = officialSteamWatch(group.watches);
        return <article className={`game-list-row ${selectedGroup?.key === group.key ? 'active' : ''}`} key={group.key}>
          <button className="game-name-button" onClick={event => choose(group, event.currentTarget)} aria-current={selectedGroup?.key === group.key ? 'true' : undefined}>
            <span className="game-row-name"><strong>{group.name}</strong><small>{best.current ? best.provider === 'steam' ? 'Steam oficial' : offerLabel(best.current) : 'Sin precio'}{group.watches[0].edition !== 'Standard' ? ` · ${group.watches[0].edition}` : ''}</small></span>
            <span className="game-row-price"><span className="sr-only">{best.current && !freshPrice(best) ? 'Último precio' : 'Mejor precio'}: </span><strong>{money(best.current?.priceCents)}</strong>
              {steam?.current && steam.id !== best.id && <small>Steam {money(steam.current.priceCents)}{!freshPrice(steam) ? ' · Antiguo' : ''}</small>}</span>
            <ChevronRight className="game-row-arrow" size={17} aria-hidden="true" />
          </button>
          <div className="group-targets">{group.watches.filter(game => game.targetCents !== null).map(game => <button key={game.id} disabled={disabled} className={`goal-pill ${game.targetReached ? 'reached' : ''}`} onClick={() => openModal({ kind: 'target', game })} title={sourceLabel(game)}>{game.provider === 'steam' ? 'Steam' : 'AKS'} ≤ {money(game.targetCents)}</button>)}</div>
        </article>;
      })}
      {!groups.length && <div className="empty-state"><h3>{games.length ? 'Sin coincidencias' : 'Sin juegos todavía'}</h3>{games.length ? <p>Prueba otro filtro.</p> : null}</div>}
    </section>
    {selected && selectedGroup && recommended && <div ref={detailRef} className="price-detail-pane" role="group" tabIndex={-1} aria-labelledby="game-detail-title">
      <button className="text-button price-back" type="button" onClick={backToList}><ArrowLeft size={17} aria-hidden="true" />Volver a juegos</button>
      <PriceDetail name={selectedGroup.name} watch={selected} watches={selectedGroup.watches} recommended={recommended} asOf={asOf} disabled={disabled} openModal={openModal} onInclude={onInclude} selectSource={onSelect} />
    </div>}
  </div>;
}
