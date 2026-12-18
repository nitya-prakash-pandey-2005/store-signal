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

const INTERVIEW_MS = 30 * 60 * 1000;

/** Plans or moves an interview. One interviewer cannot be in two places at once. */
export function planInterview(hire, { startsAt, interviewer, others, at, by }) {
  requireStage(hire, STAGE.APPLIED, STAGE.INTERVIEW);
  if (!Number.isFinite(startsAt)) throw invalid('Choose a date and time for the interview.');
  if (startsAt <= at) throw invalid('Choose a time in the future.');
  const clash = others.find(
    (o) =>
      o.id !== hire.id &&
      o.stage === STAGE.INTERVIEW &&
      o.interview.interviewer.accountId === interviewer.accountId &&
      Math.abs(o.interview.startsAt - startsAt) < INTERVIEW_MS,
  );
  if (clash) throw conflict(`${interviewer.name} already has an interview at that time.`);
  return { ...log(hire, STAGE.INTERVIEW, { at, by }), interview: { startsAt, interviewer } };
}

/** A person decides after the interview. The app never scores candidates. */
export function decide(hire, hired, { at, by, note }) {
  requireStage(hire, STAGE.APPLIED, STAGE.INTERVIEW);
  if (hired && hire.stage !== STAGE.INTERVIEW) throw conflict('Plan an interview before hiring.');
  return log(hire, hired ? STAGE.ONBOARDING : STAGE.CLOSED, { at, by, note });
}

export function finishTask(hire, key, { at, by }) {
  requireStage(hire, STAGE.ONBOARDING);
  if (!ONBOARDING.some((t) => t.key === key)) throw invalid('That is not an onboarding task.');
  return { ...hire, updatedAt: at, tasks: { ...hire.tasks, [key]: { at, by } } };
}

export const tasksLeft = (hire, onlyRequired = false) =>
  ONBOARDING.filter((t) => !hire.tasks[t.key] && (!onlyRequired || t.required));

/** Adds someone to the team. Safety tasks can never be skipped. */
export function markReady(hire, { at, by }) {
  requireStage(hire, STAGE.ONBOARDING);
  const missing = tasksLeft(hire, true);
  if (missing.length) throw conflict(`Finish first: ${missing.map((t) => t.name.toLowerCase()).join('; ')}.`);
  return log(hire, STAGE.READY, { at, by });
}
