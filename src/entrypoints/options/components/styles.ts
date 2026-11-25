// Shared class strings for the main view. They use the same variables as the
// run panel (see .app-light in tokens.css), so both look like one product.

export const RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--run-accent)]';

const BASE_BTN = `inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${RING}`;

export const BTN = `${BASE_BTN} border border-[var(--run-line-strong)] bg-[var(--run-card)] text-[var(--run-text)] hover:bg-[var(--run-card-2)]`;
export const BTN_PRIMARY = `${BASE_BTN} border border-[var(--run-accent)] bg-[var(--run-accent)] text-white hover:brightness-110`;
export const BTN_DANGER = `${BASE_BTN} border border-[var(--run-alert)] bg-[var(--run-card)] text-[var(--run-alert)] hover:bg-[var(--run-card-2)]`;
export const BTN_SMALL = 'px-2 py-0.5 text-xs';

export const FIELD = `rounded-lg border border-[var(--run-line-strong)] bg-[var(--run-card)] px-3 py-1.5 text-sm text-[var(--run-text)] ${RING}`;

export const CARD =
  'rounded-xl border border-[var(--run-line)] bg-[var(--run-card)]';

/** The small uppercase label the panel uses above each section. */
export const LABEL =
  'text-xs font-semibold uppercase tracking-wide text-[var(--run-muted)]';

export const MUTED = 'text-[var(--run-muted)]';
