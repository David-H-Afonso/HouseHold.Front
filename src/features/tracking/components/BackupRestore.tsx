import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, DatabaseBackup, FileUp, LoaderCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { BackupContents, BackupInspection, BackupRestoreResult } from '../types';
import type { ownedApi } from '../services/api';
import './BackupRestore.scss';

const metrics: Array<[keyof Omit<BackupContents, 'alreadyImported'>, string]> = [
  ['versions', 'Versiones'], ['locations', 'Ubicaciones'], ['gameSources', 'Fuentes de precio'],
  ['priceObservations', 'Lecturas históricas'], ['mangaSources', 'Fuentes de manga'], ['komgaReadings', 'Lecturas de Komga'],
];
const conflictLabels: Record<string, string> = { versions: 'versiones', locations: 'ubicaciones', prices: 'precios', manga: 'manga', komga: 'vínculos de Komga' };

function BackupCounts({ contents }: { contents: BackupContents }) {
  return <dl className="backup-restore__counts">{metrics.map(([key, title]) => <div key={key}>
    <dt>{title}</dt><dd>{contents[key].toLocaleString('es')}</dd>
  </div>)}</dl>;
}

export default function BackupRestore({ client, destination, onImported }: {
  client: ReturnType<typeof ownedApi>; destination: string; onImported: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [inspection, setInspection] = useState<BackupInspection | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [copyPreferences, setCopyPreferences] = useState(false);
  const [result, setResult] = useState<BackupRestoreResult | null>(null);
  const [busy, setBusy] = useState<'inspect' | 'apply' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const previewHeading = useRef<HTMLHeadingElement | null>(null);
  const resultHeading = useRef<HTMLHeadingElement | null>(null);
  const selected = inspection?.accounts.find(account => account.id === selectedId);
  const step = result ? 3 : inspection ? 2 : 1;

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const heading = result ? resultHeading.current : inspection ? previewHeading.current : null;
    if (!heading) return;
    heading.focus({ preventScroll: true });
    if (window.matchMedia('(max-width: 820px)').matches) heading.scrollIntoView({ block: 'start' });
  }, [inspection, result]);

  async function inspect(selectedFile: File) {
    request.current?.abort();
    setFile(selectedFile);
    setInspection(null);
    setSelectedId('');
    setCopyPreferences(false);
    setResult(null);
    setError(null);
    if (selectedFile.size < 100 || selectedFile.size > 32 * 1024 * 1024) {
      setBusy(null);
      setError('Elige una base SQLite de Watchboard de hasta 32 MiB.');
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy('inspect');
    try {
      const prepared = await client.inspectBackup(selectedFile, controller.signal);
      if (controller.signal.aborted) return;
      setInspection(prepared);
      setSelectedId(prepared.accounts.length === 1 ? prepared.accounts[0].id : '');
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'No se pudo leer la copia.');
    } finally { if (!controller.signal.aborted) setBusy(null); }
  }

  async function apply() {
    if (!file || !inspection || !selected || selected.conflicts.length || selected.alreadyImported || busy || result) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy('apply');
    setError(null);
    try {
      const imported = await client.restoreBackup(file, selected.id, inspection.fingerprint, copyPreferences, controller.signal);
      if (controller.signal.aborted) return;
      setResult(imported);
      onImported();
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'La importación no pudo completarse.');
    } finally { if (!controller.signal.aborted) setBusy(null); }
  }

  return <section className="backup-restore" aria-label="Importar copia de Watchboard" aria-busy={busy !== null}>
    <ol className="backup-restore__steps" aria-label="Pasos de la importación">{['Copia', 'Vista previa', 'Resultado'].map((label, index) =>
      <li key={label} aria-current={index + 1 === step ? 'step' : undefined}><span>{index + 1}</span>{label}</li>)}</ol>

    <div className="backup-restore__body">
      <div className="backup-restore__source">
        <DatabaseBackup size={24} aria-hidden="true" />
        <div><h2>Copia de Watchboard</h2><p>Elige la base SQLite para ver los seguimientos y las lecturas que contiene.</p></div>
        <label className="button secondary backup-restore__choose"><FileUp size={17} aria-hidden="true" /><span>{file ? 'Elegir otra copia' : 'Elegir archivo'}</span>
          <input aria-label="Archivo SQLite de Watchboard" type="file" accept=".db,.sqlite,.sqlite3" disabled={busy !== null}
            onChange={event => { const next = event.target.files?.[0]; event.target.value = ''; if (next) void inspect(next); }} />
        </label>
      </div>
      {file && <p className="backup-restore__filename"><strong>{file.name}</strong> · {Math.ceil(file.size / 1024).toLocaleString('es')} KiB</p>}
      {!inspection && !busy && <details className="backup-restore__help"><summary>Cómo preparar el archivo</summary><p>Crea una copia desde SQLite con <code>VACUUM INTO 'watchboard-copia.sqlite3';</code> (hasta 32 MiB). La copia incluye las últimas lecturas guardadas aunque Watchboard siga abierto.</p></details>}
      {busy && <p className="backup-restore__progress" role="status"><LoaderCircle size={17} className="spinning" />{busy === 'inspect' ? 'Leyendo la copia…' : 'Guardando seguimientos…'}</p>}
      {error && <div className="error-banner" role="alert">{error}{file && !inspection && <button className="text-button" type="button" onClick={() => void inspect(file)}>Reintentar</button>}</div>}

      {inspection && !result && <div className="backup-restore__preview">
        <h3 ref={previewHeading} tabIndex={-1}>Vista previa</h3>
        {inspection.accounts.length ? <>
          <label className="backup-restore__account"><span>Cuenta de Watchboard</span>
            <select value={selectedId} disabled={busy === 'apply'} onChange={event => { setSelectedId(event.target.value); setCopyPreferences(false); setError(null); }}>
              {!selectedId && <option value="">Elige una cuenta</option>}
              {inspection.accounts.map(account => <option value={account.id} key={account.id}>{account.name}</option>)}
            </select>
          </label>
          <p>Destino: <strong>{destination}</strong>. Las contraseñas y claves de acceso no se copian.</p>
          {selected && <>
            <BackupCounts contents={selected} />
            {selected.alreadyImported ? <p className="backup-restore__note">Esta copia ya se importó en tu cuenta.</p> : selected.conflicts.length > 0 ?
              <div className="backup-restore__conflicts">
                <strong>{selected.conflicts.length === 1 ? 'Hay 1 coincidencia' : `Hay ${selected.conflicts.length} coincidencias`}</strong>
                <p>No se puede importar esta cuenta sin sobrescribir datos. Revisa estos elementos de la copia:</p>
                <ul tabIndex={selected.conflicts.length > 6 ? 0 : undefined} aria-label="Elementos en conflicto">{selected.conflicts.map((item, index) => <li key={`${item.kind}-${index}`}><strong>{item.name}</strong><span>{conflictLabels[item.kind] ?? item.kind}</span></li>)}</ul>
              </div> : <>
                <label className="checkbox-field"><input type="checkbox" checked={copyPreferences} disabled={busy !== null} onChange={event => setCopyPreferences(event.target.checked)} /><span>Usar también las preferencias del widget de Watchboard</span></label>
                <div className="backup-restore__actions"><button className="button primary" type="button" disabled={busy !== null} onClick={() => void apply()}><DatabaseBackup size={17} />Importar estos datos</button></div>
              </>}
          </>}
        </> : <p>No se encontraron seguimientos en ninguna cuenta de esta copia.</p>}
      </div>}

      {result && <div className="backup-restore__result" role="status">
        <h3 ref={resultHeading} tabIndex={-1}><CheckCircle2 size={20} />{result.alreadyImported ? 'Copia ya importada' : 'Importación completa'}</h3>
        {!result.alreadyImported && <BackupCounts contents={result} />}
        {result.komgaReadings > 0 && <p>Las lecturas de Komga se conservaron. <Link to="/seguimiento?view=settings&tab=integrations">Conecta Komga</Link> para actualizarlas.</p>}
        <Link className="button secondary" to="/seguimiento">Ver mis seguimientos</Link>
      </div>}
      <p className="backup-restore__note">¿Solo quieres trasladar fuentes y preferencias? <Link to="/seguimiento?view=settings&tab=configuration">Importar configuración JSON</Link>.</p>
    </div>
  </section>;
}
