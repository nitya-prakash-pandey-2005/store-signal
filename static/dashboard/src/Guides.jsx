import React, { useCallback, useEffect, useState } from 'react';
import { call, openPage } from './api.js';

/** Adds the company guides to Confluence, one page at a time. */
export function Guides() {
  const [guides, setGuides] = useState(null);
  const [spaces, setSpaces] = useState(null);
  const [spaceId, setSpaceId] = useState('');
  const [error, setError] = useState(null);
  const [progress, setProgress] = useState(null);
  const load = useCallback(() => call('getGuides').then(setGuides, (e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const showSpaces = async () => {
    setError(null);
    try {
      const found = await call('getSpaces');
      setSpaces(found);
      setSpaceId(guides.space?.id ?? found[0]?.id ?? '');
    } catch (e) {
      setError(e.message);
    }
  };
  const add = async () => {
    setError(null);
    try {
      setProgress('Creating the home page...');
      const started = await call('startGuides', { spaceId });
      const missing = started.all.filter((g) => !started.added.includes(g.key));
      for (const [i, { key, title }] of missing.entries()) {
        setProgress(`Adding ${i + 1} of ${missing.length}: ${title}`);
        await call('addGuide', { key });
      }
      setSpaces(null);
    } catch (e) {
      setError(`${e.message} Pages that were already added are kept.`);
    } finally {
      setProgress(null);
      await load();
    }
  };
  const complete = guides && guides.added.length === guides.total;

  return (
    <>
      <div className="section-head section-gap"><h2>Company guides in Confluence</h2></div>
      <p className="row-meta">Sample guides for food safety, machines, payments, hiring and more. The app links the right guide on each ticket, and the Rovo agents answer from them.</p>
      <div aria-live="polite">
        {error && <p className="notice notice-error">{error}</p>}
        {progress && <p className="guides-progress"><span className="spinner" aria-hidden="true" />{progress}</p>}
      </div>
      {guides?.home && !progress && (
        <p>{guides.added.length} of {guides.total} guides are in {guides.space.name}. <button className="link" onClick={() => openPage(guides.home.url)}>Open in Confluence</button></p>
      )}
      {guides && !complete && !spaces && !progress && <button className="primary" onClick={showSpaces}>{guides.home ? 'Add the missing guides' : 'Choose a Confluence space'}</button>}
      {spaces && !progress && (spaces.length ? (
        <div className="add-guides">
          <label>Space<select value={spaceId} onChange={(e) => setSpaceId(e.target.value)}>{spaces.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.key})</option>)}</select></label>
          <button className="primary" disabled={!spaceId} onClick={add}>Add guides</button>
        </div>
      ) : <p>No space was found. Create a space in Confluence first, then try again.</p>)}
    </>
  );
}
