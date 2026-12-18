import { conflict, invalid } from './errors.js';

export const STAGE = Object.freeze({
  APPLIED: 'APPLIED',
  INTERVIEW: 'INTERVIEW',
  ONBOARDING: 'ONBOARDING',
  READY: 'READY',
  CLOSED: 'CLOSED',
});

export const STAGE_NAMES = {
  APPLIED: 'New',
  INTERVIEW: 'Interview planned',
  ONBOARDING: 'Onboarding',
  READY: 'Ready to work',
  CLOSED: 'Not hired',
};

/** `required` tasks must be done before someone may work with food. */
export const ONBOARDING = Object.freeze([
  { key: 'documents', name: 'Collect documents and signed offer', who: 'HR', required: true },
  { key: 'food-card', name: 'Check food handler training', who: 'HR', required: true },
  { key: 'login', name: 'Create POS login and time clock access', who: 'IT', required: false },
  { key: 'uniform', name: 'Give uniform and name badge', who: 'Store manager', required: false },
  { key: 'safety', name: 'Store tour, hygiene and safety rules', who: 'Store manager', required: true },
  { key: 'training', name: 'Role training and first shifts with a senior', who: 'Trainer', required: false },
]);

const log = (hire, stage, { at, by, note }) => ({
  ...hire,
  stage,
  updatedAt: at,
  history: [...hire.history, { stage, at, by, ...(note ? { note } : {}) }],
});

export const isOpen = (hire) => ![STAGE.READY, STAGE.CLOSED].includes(hire.stage);

const requireStage = (hire, ...stages) => {
  if (!stages.includes(hire.stage)) {
    throw conflict(`This candidate is already at: ${STAGE_NAMES[hire.stage].toLowerCase()}.`);
  }
};
