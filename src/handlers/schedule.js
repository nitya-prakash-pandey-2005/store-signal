import { findSettings, incidents, transfers } from '../container.js';

/** Runs every five minutes. One failing step must not stop the others. */
export async function runChecks() {
  if (!(await findSettings())) return;
  const steps = { transfersMovedOn: transfers.escalateOverdue, transfersRerouted: transfers.rerouteHeld, reportsGrouped: incidents.regroup };
  for (const [name, run] of Object.entries(steps)) {
    try {
      const count = await run();
      if (count) console.log(`${name}: ${count}`);
    } catch (error) {
      console.error(`${name} failed`, error);
    }
  }
}
