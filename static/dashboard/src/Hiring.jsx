import React, { useState } from 'react';
import { CATALOGUE, KINDS, findItem } from '../../../src/domain/catalogue.js';
import { ONBOARDING, STAGE, STAGE_NAMES } from '../../../src/domain/hiring.js';
import { openTicket } from './api.js';
import { PersonPicker } from './PersonPicker.jsx';

const ROLES = CATALOGUE.filter((i) => i.kind === KINDS.STAFF);
const COLUMNS = [STAGE.APPLIED, STAGE.INTERVIEW, STAGE.ONBOARDING, STAGE.READY];
const when = (time) => new Date(time).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function NewCandidate({ stores, run, busy }) {
  const submit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (await run('startHiring', Object.fromEntries(new FormData(form)), (h) => `${h.issueKey} created for ${h.name}.`)) form.reset();
  };
  return (
    <form className="panel new-candidate" onSubmit={submit}>
      <label>Candidate<input name="name" required maxLength="80" autoComplete="off" /></label>
      <label>Role<select name="roleKey">{ROLES.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</select></label>
      <label>Store
        <select name="storeId" required defaultValue="">
          <option value="" disabled>Choose a store</option>
          {stores.filter((s) => s.canAct).map((s) => <option key={s.id} value={s.id}>{s.area}</option>)}
        </select>
      </label>
      <button className="primary" disabled={busy}>Add candidate</button>
    </form>
  );
}

function Interview({ hire, run, busy, onDone }) {
  const [person, setPerson] = useState(hire.interview?.interviewer ?? null);
  const [time, setTime] = useState('');
  const save = async () => {
    const saved = await run('planInterview', { id: hire.id, startsAt: new Date(time).getTime(), accountId: person.accountId }, 'Interview planned. The interviewer is mentioned on the ticket.');
    if (saved) onDone();
  };
  return (
    <div className="interview">
      <label>Date and time<input type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} /></label>
      {person ? <p>Interviewer: {person.name} <button className="link" onClick={() => setPerson(null)}>Change</button></p> : <PersonPicker label="Interviewer" busy={busy} onPick={setPerson} />}
      <div className="item-actions">
        <button className="primary" disabled={busy || !person || !time} onClick={save}>Save interview</button>
        <button className="subtle" onClick={onDone}>Cancel</button>
      </div>
    </div>
  );
}

function Candidate({ hire, area, run, busy }) {
  const [planning, setPlanning] = useState(false);
  const act = (name, payload, text) => run(name, { id: hire.id, ...payload }, text);
  const blocked = ONBOARDING.some((t) => t.required && !hire.tasks[t.key]);
  return (
    <li className="panel candidate">
      <h3>{hire.name}</h3>
      <p className="row-meta"><span>{findItem(hire.roleKey).name}, {area}</span><button className="link" onClick={() => openTicket(hire.issueKey)}>{hire.issueKey}</button></p>
      {hire.stage === STAGE.INTERVIEW && <p>{when(hire.interview.startsAt)} with {hire.interview.interviewer.name}</p>}
      {planning && <Interview hire={hire} run={run} busy={busy} onDone={() => setPlanning(false)} />}
      {!planning && hire.stage === STAGE.APPLIED && (
        <div className="item-actions">
          <button className="primary" onClick={() => setPlanning(true)}>Plan interview</button>
          <button className="subtle" disabled={busy} onClick={() => act('decideHire', { hired: false }, 'Candidate closed.')}>Not hired</button>
        </div>
      )}
      {!planning && hire.stage === STAGE.INTERVIEW && (
        <div className="item-actions">
          <button className="primary" disabled={busy} onClick={() => act('decideHire', { hired: true }, `${hire.name} is hired. Onboarding has started.`)}>Hire</button>
          <button onClick={() => setPlanning(true)}>Move</button>
          <button className="subtle" disabled={busy} onClick={() => act('decideHire', { hired: false }, 'Candidate closed.')}>Not hired</button>
        </div>
      )}
      {hire.stage === STAGE.ONBOARDING && (
        <>
          <ul className="tasks">
            {ONBOARDING.map((t) => (
              <li key={t.key}>
                <label className="check"><input type="checkbox" checked={Boolean(hire.tasks[t.key])} disabled={busy || Boolean(hire.tasks[t.key])} onChange={() => act('finishTask', { key: t.key })} /> <span>{t.name}{t.required && <em> Required</em>}</span></label>
              </li>
            ))}
          </ul>
          <button className="primary" disabled={busy || blocked} onClick={() => act('completeHire', {}, `${hire.name} is ready to work. The staff count is updated.`)}>Ready to work</button>
        </>
      )}
    </li>
  );
}

/** Candidates from first contact to their first day. */
export function Hiring({ network, run, busy }) {
  const area = (id) => network.stores.find((s) => s.id === id)?.area ?? id;
  return (
    <>
      <NewCandidate stores={network.stores} run={run} busy={busy} />
      <div className="board">
        {COLUMNS.map((stage) => {
          const hires = network.hires.filter((h) => h.stage === stage);
          return (
            <section key={stage} aria-labelledby={`stage-${stage}`}>
              <h2 id={`stage-${stage}`}>{STAGE_NAMES[stage]} <span>{hires.length}</span></h2>
              {!hires.length && <p className="empty">No one here.</p>}
              <ul>{hires.map((h) => <Candidate key={h.id} hire={h} area={area(h.storeId)} run={run} busy={busy} />)}</ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
