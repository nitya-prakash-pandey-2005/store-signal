import ForgeReconciler, { Inline, Lozenge, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import React, { useEffect, useState } from 'react';
import { buildQueue, countByLevel } from '../domain/queue.js';
import { LEVELS, SEVERITY } from '../domain/severity.js';
import { call } from './api.js';

const LOOKS = { critical: 'removed', high: 'moved', medium: 'new', low: 'inprogress' };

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
    const load = () => call('getOverview').then((view) => setSummary({ ...view.summary, levels: countByLevel(buildQueue(view, Date.now())) }), (e) => setError(e.message));
    load();
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, []);

  if (error) return <SectionMessage appearance="warning"><Text>{error}</Text></SectionMessage>;
  if (!summary) return <Spinner label="Loading" />;
  return (
    <Stack space="space.100">
      {LEVELS.map((level) => (
        <Row key={level} name={`${SEVERITY[level].name} severity`} value={summary.levels[level].open} alertStyle={LOOKS[level]} />
      ))}
      <Row name="Chain-wide incidents" value={summary.openIncidents} alertStyle="removed" />
      <Row name="Stores still to confirm an alert" value={summary.unconfirmedAlerts} alertStyle="removed" />
    </Stack>
  );
}

ForgeReconciler.render(<Gadget />);
