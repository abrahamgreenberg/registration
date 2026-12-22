import {
  type Announcements,
  closestCenter,
  DndContext,
  type DragEndEvent,
  type DragStartEvent,
  KeyboardSensor,
  type Modifier,
  PointerSensor,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { describeAttempt } from '../../../core/describe';
import { initialState, previewOutcome } from '../../../core/engine';
import {
  type AttemptPatch,
  findDuplicateCrns,
  groupColorIndexes,
  groupSummary,
  type RulePatch,
} from '../../../core/plan';
import type { Plan } from '../../../core/schema';
import { Kbd } from '../../../ui/components/Kbd';
import { AttemptRow, ROW_GRID } from './AttemptRow';
import { InfoTip } from './InfoTip';

const restrictToVerticalAxis: Modifier = ({ transform }) => ({
  ...transform,
  x: 0,
});

type Props = {
  plan: Plan;
  onUpdate: (attemptId: string, patch: AttemptPatch) => Promise<void>;
  onDelete: (attemptId: string) => void;
  /** Move `attemptId` to where `overId` is. Should reject if it can't be saved. */
  onMove: (attemptId: string, overId: string) => Promise<void>;
  onRules: (attemptId: string, patch: RulePatch) => Promise<void>;
  selectedId: string | null;
  onSelect: (attemptId: string | null) => void;
  /** The R chip was clicked: select the row and focus the retire list. */
  onRetireClick: (attemptId: string) => void;
};

export function AttemptTable({
  plan,
  onUpdate,
  onDelete,
  onMove,
  onRules,
  selectedId,
  onSelect,
  onRetireClick,
}: Props) {
  // The only local copy of the order: a guess shown between a move and the
  // stored plan arriving. It only applies to the exact plan it was made from,
  // so any newer data from storage replaces it.
  const [guess, setGuess] = useState<{ plan: Plan; ids: string[] } | null>(
    null,
  );
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  const attempts = useMemo(() => {
    if (!guess || guess.plan !== plan) return plan.attempts;
    const byId = new Map(plan.attempts.map((a) => [a.id, a]));
    return guess.ids.flatMap((id) => byId.get(id) ?? []);
  }, [guess, plan]);
  const ids = useMemo(() => attempts.map((a) => a.id), [attempts]);

  // What each attempt's rules do, worked out by the engine from the plan.
  const info = useMemo(() => {
    const start = initialState(plan);
    return new Map(
      plan.attempts.map((a) => [
        a.id,
        {
          description: describeAttempt(plan, a.id),
          drops: previewOutcome(plan, start, a.id, 'R').retires.length,
        },
      ]),
    );
  }, [plan]);

  // No text selection while dragging.
  useEffect(() => {
    if (activeId === null) return;
    document.body.classList.add('select-none');
    return () => document.body.classList.remove('select-none');
  }, [activeId]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const move = (attemptId: string, overId: string) => {
    const from = ids.indexOf(attemptId);
    const to = ids.indexOf(overId);
    if (from === -1 || to === -1 || from === to) return;
    flushSync(() => setGuess({ plan, ids: arrayMove(ids, from, to) }));
    onMove(attemptId, overId).catch(() => setGuess(null));
  };

  const nudge = (attemptId: string, delta: -1 | 1) => {
    const neighbor = ids[ids.indexOf(attemptId) + delta];
    if (neighbor === undefined) return;
    move(attemptId, neighbor); // flushSync inside: the DOM is reordered now
    // Reordering can drop focus; keep the moved row selected and focused.
    listRef.current
      ?.querySelector<HTMLElement>(
        `[data-attempt-id="${CSS.escape(attemptId)}"]`,
      )
      ?.focus();
  };

  const onDragStart = (event: DragStartEvent) => setActiveId(event.active.id);
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    if (over) move(String(active.id), String(over.id));
  };

  const announcements: Announcements = useMemo(() => {
    const label = (id: UniqueIdentifier) => {
      const a = attempts.find((x) => x.id === id);
      return a ? `CRN ${a.crn}${a.code ? `, ${a.code}` : ''}` : 'course';
    };
    const place = (id: UniqueIdentifier) =>
      `position ${ids.indexOf(String(id)) + 1} of ${ids.length}`;
    return {
      onDragStart: ({ active }) =>
        `Picked up ${label(active.id)}, ${place(active.id)}.`,
      onDragOver: ({ active, over }) =>
        over ? `${label(active.id)} is over ${place(over.id)}.` : undefined,
      onDragEnd: ({ active, over }) =>
        over
          ? `Dropped ${label(active.id)} at ${place(over.id)}.`
          : `Dropped ${label(active.id)}.`,
      onDragCancel: ({ active }) =>
        `Cancelled. ${label(active.id)} stays at ${place(active.id)}.`,
    };
  }, [attempts, ids]);

  if (plan.attempts.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-[var(--run-line-strong)] p-6 text-[var(--run-muted)]">
        No courses yet. Add your first CRN above.
      </p>
    );
  }

  const duplicates = findDuplicateCrns(plan);
  const groupNames = new Map(plan.groups.map((g) => [g.id, g.name]));
  const colors = groupColorIndexes(plan);
  const groupChoices = groupSummary(plan);

  return (
    <div data-tour="courses">
      <div className="mb-2 flex items-center gap-2 text-xs text-[var(--run-muted)]">
        <span>
          Rules on each row: <strong>R</strong> registered, <strong>W</strong>{' '}
          waitlisted, <strong>F</strong> full.
        </span>
        <InfoTip term="the R, W and F rules">
          <strong>R</strong>: what happens to other courses when you register
          for this one (for example “R − 2” drops two). <strong>W</strong>:{' '}
          “keep” means a waitlist spot does not count and the others are still
          tried; “secure” counts it as held. <strong>F</strong>: “next” moves
          on; “retry” offers it once more after the rest. Click a chip to change
          it, or select a row for the full controls.
        </InfoTip>
      </div>
      <div
        aria-hidden="true"
        className={`${ROW_GRID} px-3 pb-1 text-xs font-medium uppercase tracking-wide text-[var(--run-muted)]`}
      >
        <span />
        <span>#</span>
        <span>Course</span>
        <span>CRN</span>
        <span>Group</span>
        <span />
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis]}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setActiveId(null)}
        accessibility={{
          announcements,
          screenReaderInstructions: {
            draggable:
              'To reorder, press Space on the drag handle, use the arrow keys to move the course, then press Space to drop it or Escape to cancel.',
          },
        }}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ol ref={listRef} className="flex flex-col gap-2">
            {attempts.map((attempt, index) => {
              const row = info.get(attempt.id);
              if (!row) return null;
              return (
                <AttemptRow
                  key={attempt.id}
                  attempt={attempt}
                  rank={index + 1}
                  groupName={
                    attempt.groupId === null
                      ? null
                      : (groupNames.get(attempt.groupId) ?? null)
                  }
                  groupColorIndex={
                    attempt.groupId === null
                      ? -1
                      : (colors.get(attempt.groupId) ?? -1)
                  }
                  isDuplicate={duplicates.has(attempt.id)}
                  groups={groupChoices}
                  onUpdate={(patch) => onUpdate(attempt.id, patch)}
                  onDelete={() => onDelete(attempt.id)}
                  onNudge={(delta) => nudge(attempt.id, delta)}
                  selected={selectedId === attempt.id}
                  inspectorOpen={selectedId !== null}
                  onSelect={() => onSelect(attempt.id)}
                  onDeselect={() => onSelect(null)}
                  onRetireClick={() => onRetireClick(attempt.id)}
                  onRules={(patch) => onRules(attempt.id, patch)}
                  description={row.description}
                  drops={row.drops}
                />
              );
            })}
          </ol>
        </SortableContext>
      </DndContext>
      <p className="mt-3 text-xs text-[var(--run-muted)]">
        Click a row to see its rules. Then <Kbd>Alt</Kbd>+<Kbd>↑</Kbd> or{' '}
        <Kbd>Alt</Kbd>+<Kbd>↓</Kbd> moves it, <Kbd>W</Kbd> and <Kbd>F</Kbd> flip
        its rules, <Kbd>Delete</Kbd> removes it. To drag with the keyboard:{' '}
        <Kbd>Space</Kbd> to pick up, arrows to move, <Kbd>Space</Kbd> to drop.
      </p>
    </div>
  );
}
