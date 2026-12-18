import ForgeReconciler, { Button, ButtonGroup, Inline, Lozenge, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import React, { useCallback, useEffect, useState } from 'react';
import { describeAmount } from '../domain/catalogue.js';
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
      {request.donorId && <Text>Giving store: {store(request.donorId)?.name}, {request.distanceKm} km away</Text>}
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
      {level && <Text>Severity: {SEVERITY[level].name}. Solve within {SEVERITY[level].targetText}.</Text>}
      {ticket?.request && <Transfer request={ticket.request} stores={ticket.stores} busy={busy} act={act} />}
      {ticket?.incident && (
        <Text>
          {ticket.incident.storeIds.length} stores reported this problem.{' '}
          {ticket.incident.alert ? `${ticket.incident.pending.length} stores still have to confirm the alert.` : 'No alert has been sent yet.'}
        </Text>
      )}
      {ticket?.report && <Text>{ticket.report.incidentId ? 'This report is part of a chain-wide incident.' : 'No other store has reported this problem yet.'}</Text>}
      {ticket && !ticket.request && !ticket.incident && !ticket.report && <Text>Store Signal is not tracking this ticket.</Text>}
    </Stack>
  );
}

ForgeReconciler.render(<Panel />);
