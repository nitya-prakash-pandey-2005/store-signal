import React, { useState } from 'react';
import { call } from './api.js';

export function Setup({ setup, onReady }) {
  const [types, setTypes] = useState([]);
  const [project, setProject] = useState(null);
  const [issueTypeId, setIssueTypeId] = useState('');
  const [withSample, setWithSample] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const attempt = async (work) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const choose = (id) => attempt(async () => {
    setProject(setup.projects.find((p) => p.id === id));
    setIssueTypeId('');
    setTypes(await call('getIssueTypes', { projectId: id }));
  });

  const save = () => attempt(async () => {
    if (withSample) await call('loadSample');
    await call('saveSetup', { projectId: project.id, projectKey: project.key, issueTypeId });
    onReady();
  });

  const demo = () => attempt(async () => {
    await call('createDemo');
    onReady();
  });

  if (!setup.isAdmin) {
    return <main className="setup"><h1>Store Signal is not set up yet</h1><p>Ask a Jira admin to open this page and choose a project.</p></main>;
  }
  return (
    <main className="setup">
      <h1>Set up Store Signal</h1>
      <section className="demo-start">
        <h2>Try it in one click</h2>
        <p>Creates a new service project, adds the food safety rule to its workflow so Jira itself refuses to close an unsafe incident, and loads the 120 sample stores.</p>
        <button type="button" className="primary" disabled={busy} onClick={demo}>{busy ? 'Creating the demo...' : 'Create demo project'}</button>
      </section>
      <p className="or">Or use a project you already have. You will become the first head office user.</p>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <label>Project
          <select required value={project?.id ?? ''} disabled={busy} onChange={(e) => choose(e.target.value)}>
            <option value="" disabled>Choose a project</option>
            {setup.projects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.key}){p.type === 'service_desk' ? ', service project' : ''}</option>)}
          </select>
        </label>
        <label>Work type for tickets
          <select required value={issueTypeId} disabled={busy || !types.length} onChange={(e) => setIssueTypeId(e.target.value)}>
            <option value="" disabled>Choose a work type</option>
            {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={withSample} onChange={(e) => setWithSample(e.target.checked)} /> Load the sample network (120 outlets around Chicago)</label>
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        <button className="primary" disabled={busy || !issueTypeId}>{busy ? 'Working...' : 'Finish setup'}</button>
      </form>
    </main>
  );
}
