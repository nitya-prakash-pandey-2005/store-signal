import ForgeReconciler, { Inline, Lozenge, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import React, { useEffect, useState } from 'react';
import { call } from './api.js';

const Row = ({ name, value, alertStyle }) => (
  <Inline spread="space-between" alignBlock="center">
    <Text>{name}</Text>
    <Lozenge appearance={value ? alertStyle : 'default'}>{String(value)}</Lozenge>
  </Inline>
);

function Gadget() {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const load = () => call('getOverview').then((view) => setSummary(view.summary), (e) => setError(e.message));
    load();
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, []);

  if (error) return <SectionMessage appearance="warning"><Text>{error}</Text></SectionMessage>;
  if (!summary) return <Spinner label="Loading" />;
  return (
    <Stack space="space.100">
      <Row name="Chain-wide incidents" value={summary.openIncidents} alertStyle="removed" />
      <Row name="Stores still to confirm an alert" value={summary.unconfirmedAlerts} alertStyle="removed" />
      <Row name="Requests for head office" value={summary.escalated} alertStyle="moved" />
      <Row name="Requests waiting for a store" value={summary.waiting} alertStyle="inprogress" />
      <Row name="Finished transfers" value={summary.completed} alertStyle="success" />
    </Stack>
  );
}

ForgeReconciler.render(<Gadget />);
