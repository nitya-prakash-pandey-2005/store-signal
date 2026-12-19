import { inMiles } from '../domain/geo.js';
import ForgeReconciler, { Button, ButtonGroup, Inline, Link, Lozenge, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import React, { useCallback, useEffect, useState } from 'react';
import { suggestedAlert } from '../domain/alerts.js';
import { describeAmount, findItem, withUnit } from '../domain/catalogue.js';
import { describeStatus, isOnLoan } from '../domain/requests.js';
import { SEVERITY, currentSeverity } from '../domain/severity.js';
import { call } from './api.js';

/** Next steps by status: endpoint, button text and the store that must act. */
const STEPS = {
  WAITING_FOR_STORE: [['acceptRequest', 'Accept', 'donorId'], ['declineRequest', 'Decline', 'donorId']],
  APPROVED: [['sendTransfer', 'Mark as sent', 'donorId']],
  SENT: [['receiveTransfer', 'Confirm receipt', 'storeId']],
};

function Transfer({ request, stores, busy, act }) {
  const store = (id) => stores.find((s) => s.id === id);
  const next = isOnLoan(request) ? [['returnTransfer', 'Confirm return', 'donorId']] : STEPS[request.status];
  const steps = (next ?? []).filter(([, , who]) => store(request[who])?.canAct);
  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center">
        <Text>{store(request.storeId)?.name} needs {describeAmount(request.itemKey, request.quantity)}</Text>
        <Lozenge appearance={request.status === 'ESCALATED' ? 'moved' : 'inprogress'}>{describeStatus(request)}</Lozenge>
      </Inline>
      {request.donorId && <Text>Giving store: {store(request.donorId)?.name}, {inMiles(request.distanceKm)} away</Text>}
      {steps.length > 0 && (
        <ButtonGroup label="Next steps">
          {steps.map(([name, text], i) => (
            <Button key={name} appearance={i ? 'default' : 'primary'} isDisabled={busy} onClick={() => act(name, { id: request.id })}>{text}</Button>
          ))}
        </ButtonGroup>
      )}
    </Stack>
  );
}

/** A problem, with the two things that help most: safe stock and a warning. */
function Report({ ticket, busy, act }) {
  const { report, reportIncident: incident, help, stores, isHeadOffice } = ticket;
  const item = findItem(report.itemKey);
  const canAct = stores.find((s) => s.id === report.storeId)?.canAct;
  const others = incident ? incident.storeIds.length - 1 : 0;
  return (
    <Stack space="space.150">
      <Text>{others > 0 ? `${others} more ${others === 1 ? 'store' : 'stores'} reported the same problem.` : 'No other store has reported this problem yet.'}</Text>
      {report.replacementKey && <Text>Replacement requested in {report.replacementKey}.</Text>}
      {!report.replacementKey && help.length > 0 && (
        <Inline space="space.100" alignBlock="center">
          <Text>{help[0].name} has {withUnit(help[0].spare, item.unit)} of safe {item.name.toLowerCase()}, {inMiles(help[0].distanceKm)} away.</Text>
          {canAct && <Button appearance="primary" isDisabled={busy} onClick={() => act('requestReplacement', { id: report.id })}>Ask for a replacement</Button>}
        </Inline>
      )}
      {incident && <Warn incident={incident} canSend={isHeadOffice} busy={busy} act={act} />}
    </Stack>
  );
}

function Warn({ incident, canSend, busy, act }) {
  if (incident.alert) return <Text>{incident.pending.length} stores still have to confirm the alert.</Text>;
  const message = suggestedAlert(incident, findItem(incident.itemKey)?.name);
  if (!canSend || !message) return <Text>No alert has been sent yet.</Text>;
  return (
    <Stack space="space.100">
      <Text>Alert: {message}</Text>
      <Button appearance="danger" isDisabled={busy} onClick={() => act('sendAlert', { id: incident.id, message })}>Warn all stores</Button>
    </Stack>
  );
}

function Panel() {
  const [ticket, setTicket] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => call('getTicket').then(setTicket, (e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const act = async (name, payload) => {
    setBusy(true);
    setError(null);
    try {
      await call(name, payload);
    } catch (e) {
      setError(e.message);
    }
    await load();
    setBusy(false);
  };

  const tracked = ticket && (ticket.incident ?? ticket.request ?? ticket.report);
  const level = tracked && currentSeverity(tracked);

  return (
    <Stack space="space.150">
      {error && <SectionMessage appearance="warning"><Text>{error}</Text></SectionMessage>}
      {!ticket && !error && <Spinner label="Loading" />}
      {ticket?.guide && <Text>Guide: <Link href={ticket.guide.url} openNewTab>{ticket.guide.title}</Link></Text>}
      {level && <Text>Severity: {SEVERITY[level].name}. Solve within {SEVERITY[level].targetText}.</Text>}
      {ticket?.request && <Transfer request={ticket.request} stores={ticket.stores} busy={busy} act={act} />}
      {ticket?.incident && (
        <>
          <Text>{ticket.incident.storeIds.length} stores reported this problem.</Text>
          {ticket.incident.status !== 'RESOLVED' && <Warn incident={ticket.incident} canSend={ticket.isHeadOffice} busy={busy} act={act} />}
        </>
      )}
      {ticket?.report && <Report ticket={ticket} busy={busy} act={act} />}
      {ticket && !ticket.request && !ticket.incident && !ticket.report && <Text>Store Signal is not tracking this ticket.</Text>}
    </Stack>
  );
}

ForgeReconciler.render(<Panel />);
