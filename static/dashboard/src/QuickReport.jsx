import React, { useEffect, useRef, useState } from 'react';
import { CATALOGUE, KINDS } from '../../../src/domain/catalogue.js';
import { inMiles } from '../../../src/domain/geo.js';
import { CATEGORIES } from '../../../src/domain/problems.js';
import { SEVERITY } from '../../../src/domain/severity.js';
import { call, openPage, openTicket } from './api.js';
import { recordVoice, shrinkPhoto } from './capture.js';
import { Icon } from './icons.jsx';
import { SeverityIcon } from './Severity.jsx';

const POLL_MS = 2000;
const SLOW_MS = 60_000;
const MAX_FILES = 3;
const STORE_KEY = 'store-signal-store';
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Remembers the store on this device. Some browsers block this, which is fine. */
const remembered = () => { try { return localStorage.getItem(STORE_KEY) ?? ''; } catch { return ''; } };
const remember = (id) => { try { localStorage.setItem(STORE_KEY, id); } catch { /* not important */ } };

const StoreSelect = ({ stores, value, onChange, none }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="">{none}</option>
    {stores.map((s) => <option key={s.id} value={s.id}>{s.area}</option>)}
  </select>
);

/** Asks only for what could not be read. */
function Questions({ missing, unclear, said, stores, busy, onAnswer, onCancel }) {
  const [answer, setAnswer] = useState({});
  const set = (field) => (value) => setAnswer((a) => ({ ...a, [field]: value }));
  const asksItem = missing.includes('item') || (missing.includes('kind') && answer.kind === 'need');
  const ready =
    (!missing.includes('store') || answer.storeId) &&
    (!missing.includes('kind') || (answer.kind === 'need' ? answer.itemKey : answer.kind)) &&
    (!missing.includes('item') || answer.itemKey) &&
    (!missing.includes('quantity') || Number(answer.quantity) > 0);
  const submit = (e) => {
    e.preventDefault();
    const { kind, ...rest } = answer;
    onAnswer({ ...rest, category: kind && kind !== 'need' ? kind : undefined });
  };
  return (
    <form className="quick-questions" onSubmit={submit}>
      <p><strong>{unclear ? 'We could not find a store problem in this' : 'One more thing'}</strong></p>
      {said && <p>You said: {said}</p>}
      {unclear && <p>Cancel it if it was a mistake. No store was asked for anything.</p>}
      {missing.includes('store') && <label>Which store is this?<StoreSelect stores={stores} value={answer.storeId ?? ''} onChange={set('storeId')} none="Choose a store" /></label>}
      {missing.includes('kind') && (
        <label>What do you need help with?
          <select value={answer.kind ?? ''} onChange={(e) => set('kind')(e.target.value)}>
            <option value="" disabled>Choose one</option>
            <option value="need">We need an item, a machine or staff</option>
            {Object.entries(CATEGORIES).map(([key, c]) => <option key={key} value={key}>{c.name} problem</option>)}
          </select>
        </label>
      )}
      {asksItem && (
        <label>Which item?
          <select value={answer.itemKey ?? ''} onChange={(e) => set('itemKey')(e.target.value)}>
            <option value="" disabled>Choose an item</option>
            {CATALOGUE.filter((i) => i.kind !== KINDS.ORDERS).map((i) => <option key={i.key} value={i.key}>{i.name}</option>)}
          </select>
        </label>
      )}
      {missing.includes('quantity') && <label>How much do you need?<input type="number" min="0.1" step="any" inputMode="decimal" value={answer.quantity ?? ''} onChange={(e) => set('quantity')(e.target.value)} /></label>}
      <div className="item-actions">
        <button className="primary" disabled={busy || !ready}>Continue</button>
        <button type="button" disabled={busy} onClick={onCancel}>Cancel this report</button>
      </div>
    </form>
  );
}

function Result({ issueKey, result, onAgain, onReplace, busy }) {
  const [nearest] = result.help;
  const level = SEVERITY[result.severity];
  return (
    <div className="quick-result">
      <p className="quick-done"><strong>{result.summary}</strong></p>
      <p className="row-meta">
        <span className="quick-level"><SeverityIcon level={result.severity} />{level.name}, solve within {level.targetText}</span>
        {result.batch && <span>Batch {result.batch}</span>}
        <button className="link" onClick={() => openTicket(issueKey)}>Open {issueKey}</button>
      </p>
      {result.spoken && <p>You said: {result.spoken}</p>}
      {!result.spoken && result.seen && <p>{result.seen}</p>}
      {result.guessed && <p>You did not say how much, so we asked for your usual minimum.</p>}
      {result.type === 'shortage' && (
        <p>{result.asked ? `We asked ${result.asked.name}, ${inMiles(result.asked.distanceKm)} away.` : 'No single store can cover this, so head office will decide.'}</p>
      )}
      {result.chainWide && <p>Other stores reported the same problem. Head office can see it.</p>}
      {result.steps.length > 0 && <><h3>Do this now</h3><ul className="quick-steps">{result.steps.map((s) => <li key={s}>{s}</li>)}</ul></>}
      {result.guide && <p><button className="link" onClick={() => openPage(result.guide.url)}>Read the guide: {result.guide.title}</button></p>}
      <div className="item-actions">
        {nearest && <button className="primary" disabled={busy} onClick={onReplace}>Ask for a replacement</button>}
        <button onClick={onAgain}>Send another report</button>
      </div>
      {nearest && <p className="row-meta">{nearest.name} has {nearest.spare} to share, {inMiles(nearest.distanceKm)} away.</p>}
    </div>
  );
}

/** One photo, voice note or line of text. The app makes the ticket. */
export function QuickReport({ stores, run, busy, onChange }) {
  const [storeId, setStoreId] = useState(() => (stores.length === 1 ? stores[0].id : stores.some((s) => s.id === remembered()) ? remembered() : ''));
  const [files, setFiles] = useState([]);
  const [text, setText] = useState('');
  const [recording, setRecording] = useState(null);
  const [error, setError] = useState(null);
  const [step, setStep] = useState(null);
  const [report, setReport] = useState(null);
  const [slow, setSlow] = useState(false);
  const stopRef = useRef(null);
  const headingRef = useRef(null);
  const issueKey = report?.issueKey;
  const reading = report && ['queued', 'working'].includes(report.status);

  useEffect(() => () => stopRef.current?.(), []);

  useEffect(() => {
    if (!reading) return undefined;
    const started = Date.now();
    let live = true;
    let timer;
    const look = async () => {
      try {
        const next = await call('getQuickReport', { issueKey });
        if (!live) return;
        setReport(next);
        if (next.status === 'done') onChange();
        if (!['queued', 'working'].includes(next.status)) return;
      } catch { /* The connection can drop for a moment. Keep looking. */ }
      if (!live) return;
      setSlow(Date.now() - started > SLOW_MS);
      timer = setTimeout(look, POLL_MS);
    };
    timer = setTimeout(look, POLL_MS);
    return () => { live = false; clearTimeout(timer); };
  }, [reading, issueKey, onChange]);

  const add = (file) => setFiles((f) => [...f, file].slice(0, MAX_FILES));
  const pickPhoto = async (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      add({ kind: 'photo', file: await shrinkPhoto(file) });
    } catch (err) {
      setError(err.message);
    }
  };
  const speak = async () => {
    if (recording !== null) return stopRef.current?.();
    setError(null);
    const finish = () => { setRecording(null); stopRef.current = null; };
    try {
      stopRef.current = await recordVoice({
        onTick: setRecording,
        onDone: (note) => { finish(); add({ kind: 'voice', ...note }); },
        onError: (err) => { finish(); setError(err.message); },
      });
      setRecording(0);
    } catch (err) {
      setError(err.message);
    }
    return undefined;
  };
  const send = async () => {
    setError(null);
    setStep('Sending...');
    try {
      if (storeId) remember(storeId);
      const { issueKey: key } = await call('startQuickReport', { storeId: storeId || undefined, text });
      for (const { file } of files) await call('addQuickFile', { issueKey: key, file });
      await call('sendQuickReport', { issueKey: key });
      setReport({ issueKey: key, status: 'queued' });
      setSlow(false);
      setFiles([]);
      setText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setStep(null);
    }
  };
  const answer = async (values) => {
    setError(null);
    setStep('Sending...');
    try {
      await call('answerQuickReport', { issueKey, ...values });
      setReport({ issueKey, status: 'queued' });
    } catch (err) {
      setError(err.message);
    } finally {
      setStep(null);
    }
  };
  const cancel = async () => {
    setError(null);
    setStep('Cancelling...');
    try {
      await call('cancelQuickReport', { issueKey });
      setReport(null);
      headingRef.current?.focus();
    } catch (err) {
      setError(err.message);
    } finally {
      setStep(null);
    }
  };
  const again = () => { setReport(null); setError(null); headingRef.current?.focus(); };
  const full = files.length >= MAX_FILES;
  const something = files.length > 0 || text.trim();

  return (
    <section className="panel quick" aria-labelledby="quick-title">
      <h2 id="quick-title" tabIndex={-1} ref={headingRef}>What happened?</h2>
      <div aria-live="polite">
        {error && <p className="notice notice-error">{error}</p>}
        {reading && (
          <div className="quick-wait">
            <span className="spinner" aria-hidden="true" />
            <p><strong>Making your ticket</strong><br />{slow ? 'This takes longer than usual. You can leave this page, and the ticket will still be finished.' : 'We are reading what you sent.'}</p>
          </div>
        )}
        {report?.status === 'done' && (
          <Result issueKey={issueKey} result={report.result} busy={busy} onAgain={again} onReplace={async () => { if (await run('requestReplacement', { id: report.result.id }, (r) => `${r.issueKey} created.`)) again(); }} />
        )}
        {report?.status === 'waiting' && <Questions missing={report.missing} unclear={report.unclear} said={report.said} stores={stores} busy={Boolean(step)} onAnswer={answer} onCancel={cancel} />}
        {report?.status === 'failed' && (
          <div className="quick-result">
            <p>We could not finish reading this. Your ticket {issueKey} is saved.</p>
            <div className="item-actions">
              {report.canRetry && <button className="primary" disabled={Boolean(step)} onClick={() => answer({})}>Try again</button>}
              <button onClick={() => openTicket(issueKey)}>Open the ticket</button>
              <button onClick={again}>Send another report</button>
            </div>
          </div>
        )}
      </div>
      {!report && (
        <>
          <p className="quick-about">Take a photo or say it in your own words. We make the ticket and look for help nearby.</p>
          <div className="quick-buttons">
            <label className={`quick-button quick-photo${full || step ? ' is-off' : ''}`}>
              <Icon name="camera" />Take a photo
              <input className="visually-hidden" type="file" accept="image/*" capture="environment" disabled={full || Boolean(step)} onChange={pickPhoto} />
            </label>
            <button className={`quick-button${recording !== null ? ' is-recording' : ''}`} disabled={(full && recording === null) || Boolean(step)} onClick={speak}>
              <Icon name={recording !== null ? 'stop' : 'mic'} />{recording !== null ? `Stop ${clock(recording)}` : 'Speak'}
            </button>
          </div>
          {files.length > 0 && (
            <ul className="quick-files">
              {files.map((f, i) => (
                <li key={i}>
                  {f.kind === 'photo' ? <img src={f.file} alt={`Photo ${i + 1}`} /> : <span className="quick-voice"><Icon name="mic" />{clock(f.seconds)}</span>}
                  <button className="link" disabled={Boolean(step)} onClick={() => setFiles(files.filter((_, n) => n !== i))}>Remove<span className="visually-hidden"> file {i + 1}</span></button>
                </li>
              ))}
            </ul>
          )}
          <div className="quick-more">
            <label>Or type a few words<input value={text} maxLength={1000} placeholder="We are out of cheese" onChange={(e) => setText(e.target.value)} /></label>
            {stores.length > 1 && <label>Store<StoreSelect stores={stores} value={storeId} onChange={setStoreId} none="Find it in my message" /></label>}
          </div>
          <div className="quick-send">
            <button className="primary" disabled={!something || recording !== null || Boolean(step)} onClick={send}>{step ?? 'Send report'}</button>
            <label className={`link-label${full || step ? ' is-off' : ''}`}>Choose a saved photo<input className="visually-hidden" type="file" accept="image/*" disabled={full || Boolean(step)} onChange={pickPhoto} /></label>
          </div>
        </>
      )}
    </section>
  );
}
