import { useCallback, useEffect, useRef, useState } from 'react';
import { attemptLabel } from '../../core/describe';
import { type Outcome, previewOutcome, type RunState } from '../../core/engine';
import type { Run } from '../../core/runSchema';
import type { Attempt } from '../../core/schema';
import { type ActionResult, sendMessage } from '../../messaging/protocol';
import {
  announceApply,
  announceChange,
  friendlyMessage,
  noticeFor,
} from '../runView';

const NOTICE_MS = 3000;
const COPIED_MS = 1200;

type Input = {
  run: Run | null;
  state: RunState | null;
  nextUp: Attempt | null;
  /** The run shown is a dry run: leaving it forgets it. */
  dry?: boolean;
};

/**
 * Every change goes through the typed messaging client; nothing here writes
 * to storage. Also keeps the short-lived notice, the "Copied" flash and the
 * text for the screen-reader live region.
 */
export function useRunActions({ run, state, nextUp, dry = false }: Input) {
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [unreachable, setUnreachable] = useState(false);

  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  const showNotice = useCallback((text: string | null) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(text);
    if (text) {
      noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS);
    }
  }, []);

  const flashCopied = useCallback(() => {
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    setCopied(true);
    copiedTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
  }, []);

  // Changes the panel did not make (a global shortcut) are announced by
  // comparing runs. Changes it did make are announced from their result, so
  // while one is in flight this stays quiet.
  const busy = useRef(0);
  const seen = useRef<{ run: Run; steps: number; dry: boolean } | null>(null);
  const handled = useRef<number | null>(null);
  useEffect(() => {
    if (!run) {
      seen.current = null;
      return;
    }
    if (busy.current > 0) return;
    const before = seen.current;
    seen.current = { run, steps: run.events.length, dry };
    if (handled.current === run.events.length) {
      handled.current = null;
      return;
    }
    if (before && before.dry === dry && before.run.cycleId === run.cycleId) {
      const text = announceChange(before.run, run);
      if (text) setAnnouncement(text);
    }
  }, [run, dry]);

  /** Sends one message; a failure to reach the worker is its own state. */
  async function send(go: () => Promise<ActionResult>) {
    busy.current++;
    try {
      const result = await go();
      setUnreachable(false);
      return result;
    } catch {
      setUnreachable(true);
      return null;
    } finally {
      busy.current--;
    }
  }

  const apply = async (outcome: Outcome) => {
    if (!nextUp || !state || !run) return;
    const acted = nextUp;
    const dropped = previewOutcome(run.plan, state, acted.id, outcome).retires;
    const droppedLabels = run.plan.attempts
      .filter((a) => dropped.includes(a.id))
      .map(attemptLabel);
    const result = await send(() =>
      sendMessage('applyOutcome', { outcome, expectedAttemptId: acted.id }),
    );
    if (!result) return;
    showNotice(noticeFor(result, result.run?.nextUp?.crn ?? null));
    if (result.apply?.kind === 'applied') {
      handled.current = result.run?.steps ?? null;
      setAnnouncement(
        announceApply({
          outcome,
          label: attemptLabel(acted),
          dropped: droppedLabels,
          next: result.run?.nextUp
            ? { label: result.run.nextUp.label, crn: result.run.nextUp.crn }
            : null,
          copied: result.copied,
        }),
      );
    }
  };

  const undo = async () => {
    const result = await send(() => sendMessage('undo', undefined));
    if (!result) return;
    showNotice(noticeFor(result, result.run?.nextUp?.crn ?? null));
    if (result.ok) {
      handled.current = result.run?.steps ?? null;
      const next = result.run?.nextUp;
      setAnnouncement(
        `Undid the last outcome. ${
          next ? `Next up: ${next.label}, ${next.crn}.` : 'Run finished.'
        }${result.copied === true ? ' Copied.' : ''}`,
      );
    }
  };

  const copy = async () => {
    if (!nextUp) return;
    const crn = nextUp.crn;
    const result = await send(() => sendMessage('copyNext', undefined));
    if (!result) return;
    if (result.ok && result.copied === true) {
      flashCopied();
      setAnnouncement(`Copied ${crn}.`);
    } else {
      showNotice(noticeFor({ ...result, copied: result.copied ?? false }, crn));
    }
  };

  const setAutoCopy = async (value: boolean) => {
    const result = await send(() => sendMessage('setAutoCopy', { value }));
    if (result && !result.ok) showNotice(friendlyMessage(result));
  };

  const end = async () => {
    const result = await send(() =>
      sendMessage(dry ? 'endDryRun' : 'endRun', undefined),
    );
    if (result && !result.ok) showNotice(friendlyMessage(result));
  };

  return {
    apply,
    undo,
    copy,
    setAutoCopy,
    end,
    notice,
    copied,
    announcement,
    unreachable,
  };
}
