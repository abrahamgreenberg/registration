import { ArrowLeftRight, DoorOpen, Settings2, Star } from 'lucide-react';
import { KIND_INFO, type Kind } from '../../../core/kinds';
import { InfoTip } from './InfoTip';

const ICONS: Record<Kind, typeof Star> = {
  priority: Star,
  open: DoorOpen,
  adddrop: ArrowLeftRight,
  custom: Settings2,
};

export function KindIcon({
  kind,
  className,
}: {
  kind: Kind;
  className?: string;
}) {
  const Icon = ICONS[kind];
  return <Icon aria-hidden="true" className={className ?? 'h-4 w-4'} />;
}

/** "★ Priority" with a "?" that says what that kind of cycle is. */
export function KindBadge({ kind }: { kind: Kind }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <KindIcon kind={kind} className="h-4 w-4 text-[var(--run-accent)]" />
      {KIND_INFO[kind].label}
      <InfoTip term={`${KIND_INFO[kind].label} registration`}>
        {KIND_INFO[kind].long}
      </InfoTip>
    </span>
  );
}
