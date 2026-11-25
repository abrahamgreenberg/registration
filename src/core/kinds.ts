import type { Cycle } from './schema';

export type Kind = Cycle['kind'];

export const KINDS: Kind[] = ['priority', 'open', 'adddrop', 'custom'];

export const KIND_INFO: Record<
  Kind,
  { label: string; short: string; long: string }
> = {
  priority: {
    label: 'Priority',
    short: 'An early window for some students.',
    long: 'Priority registration is an early window for some students, often by class year, honors or program (for example seniors first). Your window opens at a set time and you have a head start on popular courses.',
  },
  open: {
    label: 'Open',
    short: 'Everyone can register.',
    long: 'Open registration is when every eligible student can register. Seats are first come, first served, so popular courses can fill within minutes.',
  },
  adddrop: {
    label: 'Add/drop',
    short: 'Adjust your schedule.',
    long: 'Add/drop is the period for changing a schedule you already have: swapping sections, adding a course that opened up or dropping one. Seats appear as other students drop.',
  },
  custom: {
    label: 'Custom',
    short: 'Anything else.',
    long: 'Use Custom for anything that does not fit the others, such as a summer session or a special permit window.',
  },
};

export const KIND_LABELS: Record<Kind, string> = {
  priority: KIND_INFO.priority.label,
  open: KIND_INFO.open.label,
  adddrop: KIND_INFO.adddrop.label,
  custom: KIND_INFO.custom.label,
};
