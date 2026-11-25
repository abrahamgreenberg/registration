import type { AttemptDescription } from '../../../core/describe';
import type { Attempt } from '../../../core/schema';

const CHIP =
  'rounded-full border px-2 py-0.5 font-[family-name:var(--font-mono)] text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--run-accent)]';
const NEUTRAL =
  'border-[var(--run-line)] bg-[var(--run-card)] text-[var(--run-muted)] hover:bg-black/5';
const TEAL =
  'border-transparent bg-[var(--chip-ready-bg)] text-[var(--chip-ready-fg)]';
const AMBER =
  'border-transparent bg-[var(--chip-draft-bg)] text-[var(--chip-draft-fg)]';

/** "Registered: drops X." becomes "When registered: drops X." */
function whenSentence(sentence: string): string {
  return sentence
    .replace(/^Registered:/, 'When registered:')
    .replace(/^Waitlisted:/, 'When waitlisted:')
    .replace(/^Full:/, 'When full:');
}

type Props = {
  attempt: Attempt;
  /** How many attempts registering this one drops right away. */
  drops: number;
  description: AttemptDescription;
  onRetireClick: () => void;
  onToggleW: () => void;
  onToggleF: () => void;
};

/** Three compact buttons showing what each outcome does for this attempt. */
export function RuleChips({
  attempt,
  drops,
  description,
  onRetireClick,
  onToggleW,
  onToggleF,
}: Props) {
  const secure = attempt.onWaitlisted === 'secure';
  const retry = attempt.onFull === 'retryOnce';
  return (
    <span className="flex shrink-0 items-center gap-1">
      <button
        type="button"
        onClick={onRetireClick}
        title={description.onR}
        aria-label={`${whenSentence(description.onR)} Click to edit what it drops.`}
        className={`${CHIP} ${NEUTRAL}`}
      >
        {drops > 0 ? `R − ${drops}` : 'R'}
      </button>
      <button
        type="button"
        onClick={onToggleW}
        title={description.onW}
        aria-label={`${whenSentence(description.onW)} Click to change.`}
        className={`${CHIP} ${secure ? TEAL : NEUTRAL}`}
      >
        {secure ? 'W secure' : 'W keep'}
      </button>
      <button
        type="button"
        onClick={onToggleF}
        title={description.onF}
        aria-label={`${whenSentence(description.onF)} Click to change.`}
        className={`${CHIP} ${retry ? AMBER : NEUTRAL}`}
      >
        {retry ? 'F retry' : 'F next'}
      </button>
    </span>
  );
}
