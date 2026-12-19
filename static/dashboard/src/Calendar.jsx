import React, { useMemo, useState } from 'react';
import { agenda, googleLink, isOutdated } from '../../../src/domain/calendar.js';
import { MACHINES, nextServiceAt, serviceState } from '../../../src/domain/maintenance.js';
import { openPage, openTicket } from './api.js';

const day = (time) => new Date(time).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const hour = (time) => new Date(time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const short = (time) => new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const STATES = { overdue: 'Late', soon: 'Due soon', 'to-confirm': 'Confirm it is done', booked: 'Booked', fine: 'Up to date', unknown: 'No record yet' };
const ORDER = ['overdue', 'to-confirm', 'soon', 'unknown', 'booked', 'fine'];

function BookForm({ choice, stores, run, busy, onDone }) {
  const [form, setForm] = useState({ technician: '', time: '', ...choice });
  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    const { time, ...rest } = form;
    if (await run('bookService', { ...rest, startsAt: new Date(time).getTime() }, (s) => `${s.issueKey}: service booked.`)) onDone();
  };
  return (
    <form className="panel book-service" onSubmit={submit}>
      <h2>Book maintenance</h2>
      <label>Store<select required value={form.storeId} onChange={set('storeId')}><option value="" disabled>Choose a store</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.area}</option>)}</select></label>
      <label>Machine<select value={form.machine} onChange={set('machine')}>{Object.entries(MACHINES).map(([key, m]) => <option key={key} value={key}>{m.name}</option>)}</select></label>
      <label>Date and time<input type="datetime-local" required value={form.time} onChange={set('time')} /></label>
      <label>Technician or company<input required maxLength="80" value={form.technician} onChange={set('technician')} /></label>
      <button className="primary" disabled={busy}>Book</button>
    </form>
  );
}

/** Interviews and machine service in one place. */
export function Calendar({ network, run, busy, initialStore }) {
  const mine = network.stores.filter((s) => s.canAct);
  const [storeId, setStoreId] = useState('');
  const [choice, setChoice] = useState({ storeId: initialStore ?? (mine.length === 1 ? mine[0].id : ''), machine: 'fryer' });
  const area = useMemo(() => new Map(network.stores.map((s) => [s.id, s.area])), [network]);
  const now = Date.now();
  const only = (d) => !storeId || d.storeId === storeId;
  const events = agenda(network).filter((e) => only(e) && e.endsAt > now);
  const days = [...new Set(events.map((e) => day(e.startsAt)))];
  const machines = network.services
    .filter(only)
    .map((s) => ({ ...s, state: serviceState(s, now) }))
    .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || (nextServiceAt(a) ?? 0) - (nextServiceAt(b) ?? 0));
  const shown = storeId ? machines : machines.filter((m) => ['overdue', 'to-confirm', 'soon'].includes(m.state));
  const pick = (m) => { setChoice({ storeId: m.storeId, machine: m.machine, at: Date.now() }); document.querySelector('.book-service input')?.focus(); };

  return (
    <>
      <label className="operation-filter">Show
        <select value={storeId} onChange={(e) => setStoreId(e.target.value)}><option value="">All stores</option>{mine.map((s) => <option key={s.id} value={s.id}>{s.area}</option>)}</select>
      </label>
      <div className="calendar">
        <div>
          <section className="panel">
            <h2>Coming up</h2>
            {!events.length && <p className="row-meta">No interview or service is planned.</p>}
            {days.map((d) => (
              <div key={d} className="day">
                <h3>{d}</h3>
                <ul className="rows">
                  {events.filter((e) => day(e.startsAt) === d).map((e) => (
                    <li key={`${e.kind}-${e.id}`} className="row event">
                      <p className="event-time">{hour(e.startsAt)}</p>
                      <div><p className="row-title">{e.title}</p><p className="row-meta"><span>{e.where}</span><span>{e.about}</span><button className="link" onClick={() => openTicket(e.issueKey)}>{e.issueKey}</button></p></div>
                      <div className="event-actions">
                        {e.google?.meetUrl && <button className="primary" onClick={() => openPage(e.google.meetUrl)}>Join Meet</button>}
                        {(!e.google || isOutdated(e)) && <button disabled={busy} onClick={() => run('addToGoogle', { kind: e.kind, id: e.id }, (r) => (r.meetUrl ? 'Added to your calendar with a Meet link.' : 'Added to your calendar.'))}>{e.google ? 'Update my calendar' : 'Add to my calendar'}</button>}
                        {e.google?.url && !isOutdated(e) && <button onClick={() => openPage(e.google.url)}>Open in Google</button>}
                        {!e.google && <button className="link" onClick={() => openPage(googleLink(e))}>Without sign-in</button>}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
          <section className="panel">
            <h2>Machines to look at</h2>
            {!network.services.length && <p className="row-meta">No service is recorded yet. Book the first one{network.isHeadOffice && <>, or <button className="link" disabled={busy} onClick={() => run('loadSampleServices', {}, (r) => `${r.added} sample service dates added.`)}>add sample dates for the demo</button></>}.</p>}
            {network.services.length > 0 && !shown.length && <p className="row-meta">Every machine is up to date.</p>}
            <ul className="rows">
              {shown.slice(0, 20).map((m) => (
                <li key={m.id} className="row">
                  <div>
                    <p className="row-title">{MACHINES[m.machine].name}, {area.get(m.storeId)}</p>
                    <p className="row-meta"><span className={`state state-${m.state}`}>{STATES[m.state]}</span>{m.lastAt && <span>Last service {short(m.lastAt)}</span>}{m.booking && <span>Booked for {short(m.booking.startsAt)}</span>}</p>
                  </div>
                  {m.booking && <button className={m.state === 'to-confirm' ? 'primary' : undefined} disabled={busy} onClick={() => run('finishService', { storeId: m.storeId, machine: m.machine }, 'Service recorded as done.')}>Mark as done</button>}
                  {!m.booking && <button disabled={busy} onClick={() => pick(m)}>Book</button>}
                </li>
              ))}
            </ul>
            {shown.length > 20 && <p className="row-meta">{shown.length - 20} more. Choose a store to see all its machines.</p>}
          </section>
        </div>
        <BookForm key={`${choice.storeId}-${choice.machine}-${choice.at ?? 0}`} choice={{ storeId: choice.storeId, machine: choice.machine }} stores={mine} run={run} busy={busy} onDone={() => setChoice({ storeId: '', machine: 'fryer', at: Date.now() })} />
      </div>
    </>
  );
}
