import { Plus } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { MAX_CODE, MAX_TITLE } from '../../../core/limits';
import { type AddAttemptInput, validateCrn } from '../../../core/plan';
import { InfoTip } from './InfoTip';
import { Kbd } from './Kbd';
import { FIELD as BASE_FIELD, BTN_PRIMARY } from './styles';

const FIELD = `w-full ${BASE_FIELD}`;

type Errors = { crn?: string; code?: string; title?: string };

function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/** `onAdd` should reject if the course could not be saved. */
export function QuickAdd({
  onAdd,
}: {
  onAdd: (input: AddAttemptInput) => Promise<void>;
}) {
  const [crn, setCrn] = useState('');
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const crnRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  // Q focuses the CRN input from anywhere outside a text field.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'q') return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.defaultPrevented || isTextField(event.target)) return;
      event.preventDefault();
      crnRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;

    const result = validateCrn(crn);
    const found: Errors = {};
    if (!result.ok) found.crn = result.message;
    if (code.trim().length > MAX_CODE) {
      found.code = `Course code must be ${MAX_CODE} characters or fewer.`;
    }
    if (title.trim().length > MAX_TITLE) {
      found.title = `Title must be ${MAX_TITLE} characters or fewer.`;
    }
    setErrors(found);
    setSubmitError(null);
    if (found.crn) return crnRef.current?.focus();
    if (found.code) return codeRef.current?.focus();
    if (found.title) return titleRef.current?.focus();
    if (!result.ok) return;

    setBusy(true);
    try {
      await onAdd({
        crn: result.value,
        code: code.trim(),
        title: title.trim(),
      });
      setCrn('');
      setCode('');
      setTitle('');
      crnRef.current?.focus();
    } catch (e) {
      setSubmitError(
        `Couldn't add the course: ${e instanceof Error ? e.message : String(e)}`,
      );
    } finally {
      setBusy(false);
    }
  };

  const clear = (key: keyof Errors) =>
    setErrors((e) => ({ ...e, [key]: undefined }));

  return (
    <form
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        setCrn('');
        setCode('');
        setTitle('');
        setErrors({});
        setSubmitError(null);
        if (e.target instanceof HTMLElement) e.target.blur();
      }}
      noValidate
      aria-label="Add a course"
      className="mb-4 rounded-xl border border-[var(--run-line)] bg-[var(--run-card)] p-4"
    >
      <div className="grid items-start gap-3 sm:grid-cols-[7rem_9rem_minmax(0,1fr)_auto]">
        <div>
          <div className="mb-1 flex items-center gap-1.5">
            <label htmlFor="quick-crn" className="text-sm font-medium">
              CRN
            </label>
            <InfoTip term="a CRN">
              Course Reference Number: the number (usually 5 digits) your school
              uses for one section of a course. It is what you paste into the
              registration form.
            </InfoTip>
          </div>
          <input
            id="quick-crn"
            ref={crnRef}
            value={crn}
            inputMode="numeric"
            autoComplete="off"
            onChange={(e) => {
              setCrn(e.target.value);
              clear('crn');
            }}
            aria-invalid={errors.crn ? true : undefined}
            aria-describedby={errors.crn ? 'quick-crn-error' : undefined}
            className={`${FIELD} font-[family-name:var(--font-mono)]`}
          />
          {errors.crn && (
            <p
              id="quick-crn-error"
              className="mt-1 text-sm text-[var(--run-alert)]"
            >
              {errors.crn}
            </p>
          )}
        </div>

        <div>
          <div className="mb-1 flex items-center gap-1.5">
            <label htmlFor="quick-code" className="text-sm font-medium">
              Course code
            </label>
            <InfoTip term="a course code">
              The short name you know the course by, like MATH 101. It is only
              for you, so you can tell courses apart.
            </InfoTip>
          </div>
          <input
            id="quick-code"
            ref={codeRef}
            value={code}
            autoComplete="off"
            onChange={(e) => {
              setCode(e.target.value);
              clear('code');
            }}
            aria-invalid={errors.code ? true : undefined}
            aria-describedby={errors.code ? 'quick-code-error' : undefined}
            placeholder="MATH 101"
            className={FIELD}
          />
          {errors.code && (
            <p
              id="quick-code-error"
              className="mt-1 text-sm text-[var(--run-alert)]"
            >
              {errors.code}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="quick-title"
            className="mb-1 block text-sm font-medium"
          >
            Title{' '}
            <span className="font-normal text-[var(--run-muted)]">
              (optional)
            </span>
          </label>
          <input
            id="quick-title"
            ref={titleRef}
            value={title}
            autoComplete="off"
            onChange={(e) => {
              setTitle(e.target.value);
              clear('title');
            }}
            aria-invalid={errors.title ? true : undefined}
            aria-describedby={errors.title ? 'quick-title-error' : undefined}
            className={FIELD}
          />
          {errors.title && (
            <p
              id="quick-title-error"
              className="mt-1 text-sm text-[var(--run-alert)]"
            >
              {errors.title}
            </p>
          )}
        </div>

        <div className="sm:pt-6">
          <button
            type="submit"
            disabled={busy}
            title="Add this course to the end of the list"
            className={BTN_PRIMARY}
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            Add
          </button>
        </div>
      </div>

      {submitError && (
        <p role="alert" className="mt-3 text-sm text-[var(--run-alert)]">
          {submitError}
        </p>
      )}
      <p className="mt-3 text-xs text-[var(--run-muted)]">
        <Kbd>Enter</Kbd> add · <Kbd>Esc</Kbd> clear · <Kbd>Q</Kbd> jump to the
        CRN field
      </p>
    </form>
  );
}
