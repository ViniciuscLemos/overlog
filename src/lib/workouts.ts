// Logging a workout and what to do next time. No database in here, so it's all tested on its own.
import { lang, locale, t } from './i18n';

export interface PlannedExercise {
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
  restSeconds: number;
  note: string;
}

export interface SetLike {
  weightKg: number | null;
  reps: number | null;
  rir: number | null;
  done: boolean;
}

// "82,5" from the iPhone's decimal keyboard, "82.5", " 80 ", and "82,5 kg" or "10x"
// from someone who types the unit out of habit
export function parseNumber(text: string): number | null {
  const clean = text.trim().toLowerCase().replace(/\s*(kg|x|reps?)$/, '');
  const n = Number(clean.replace(',', '.'));
  return clean === '' || !Number.isFinite(n) || n < 0 ? null : n;
}

// some gyms have plates and dumbbells in pounds: "45 lb" is typed as it reads and kept in kg,
// to one decimal, so the progression and the charts don't mix units
const LB = 0.45359237;
export function parseWeight(text: string): number | null {
  const pounds = text.trim().toLowerCase().match(/^(.*?)\s*(lbs?|libras?)$/);
  if (!pounds) return parseNumber(text);
  const n = parseNumber(pounds[1]!);
  return n === null ? null : Math.round(n * LB * 10) / 10;
}

export const formatKg = (kg: number) => {
  const text = String(Math.round(kg * 100) / 100);
  return lang === 'pt' ? text.replace('.', ',') : text;
};

export const formatSet = (s: Pick<SetLike, 'weightKg' | 'reps' | 'rir'>) => {
  const weight = s.weightKg ? `${formatKg(s.weightKg)} kg × ` : '';
  const rir = s.rir === null ? '' : ` (RIR ${s.rir})`;
  return `${weight}${s.reps ?? '?'}${s.weightKg ? '' : ' reps'}${rir}`;
};

// smallest jump people usually have: 1 kg plates on each side, 2 kg dumbbells, one plate on the stack
const INCREMENT: Record<string, number> = {
  barbell: 2, smith: 2, 'e-z curl bar': 2, dumbbell: 2, machine: 5, cable: 2.5, plate: 2, kettlebells: 4,
};
export const incrementFor = (equipment: string) => INCREMENT[equipment] ?? 2;

// the plates found in most gyms here, heaviest first
const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

/**
 * What goes on each side of a 20 kg bar for this total, heaviest plates first: 70 kg is
 * [25], 85 kg is [25, 5, 2.5]. An empty list is the bar alone; null when it can't be made (under the bar, or
 * a total that needs plates smaller than 1.25).
 */
export function platesPerSide(totalKg: number, barKg = 20): number[] | null {
  let side = Math.round(((totalKg - barKg) / 2) * 100) / 100;
  if (side < 0) return null;
  const plates: number[] = [];
  for (const plate of PLATES) {
    while (side >= plate - 1e-9) {
      plates.push(plate);
      side = Math.round((side - plate) * 100) / 100;
    }
  }
  return side === 0 ? plates : null;
}

/**
 * Warm-up sets before a barbell weight: the bar alone, then about 50%, 70% and 85% of it with
 * fewer reps each time, so the work sets start warm without tiring them. Rounded to 2.5 kg (what
 * the smallest plates make), and a step that would land on the bar or on the weight itself is
 * dropped. Nothing for a weight light enough to start on.
 */
export function warmUps(workKg: number, barKg = 20): { weightKg: number; reps: number }[] {
  if (workKg < barKg * 2) return [];
  const sets = [{ weightKg: barKg, reps: 10 }];
  for (const [share, reps] of [[0.5, 5], [0.7, 3], [0.85, 2]] as const) {
    const weightKg = Math.round((workKg * share) / 2.5) * 2.5;
    if (weightKg > sets[sets.length - 1]!.weightKg && weightKg < workKg) sets.push({ weightKg, reps });
  }
  return sets;
}

export type Step =
  | { kind: 'first' }
  | { kind: 'up'; weightKg: number; from: number }
  | { kind: 'reps'; weightKg: number }
  | { kind: 'down'; weightKg: number }
  | { kind: 'closer'; weightKg: number };

/**
 * Double progression: stay on a weight until every set hits the top of the rep range, then go up.
 * RIR decides the edge cases: far from failure means the set didn't count much, and missing the
 * bottom of the range at RIR 0 means the weight is too heavy.
 */
export function nextStep(last: SetLike[], target: { repMin: number; repMax: number }, increment: number): Step {
  const done = last.filter((s) => s.done && s.reps !== null);
  if (!done.length) return { kind: 'first' };
  const weightKg = Math.max(...done.map((s) => s.weightKg ?? 0));
  const work = done.filter((s) => (s.weightKg ?? 0) === weightKg);
  const reps = work.map((s) => s.reps!);
  const rirs = work.map((s) => s.rir).filter((r): r is number => r !== null);

  if (reps.every((r) => r >= target.repMax)) return { kind: 'up', weightKg: weightKg + increment, from: weightKg };
  if (reps[0] < target.repMin && rirs.length && rirs[0] === 0) {
    return { kind: 'down', weightKg: Math.max(0, weightKg - increment) };
  }
  if (rirs.length && rirs.every((r) => r >= 3)) return { kind: 'closer', weightKg };
  return { kind: 'reps', weightKg };
}

export function stepText(step: Step, bodyweight: boolean) {
  const kg = (n: number) => (bodyweight && n === 0 ? t.step.bodyweight : `${formatKg(n)} kg`);
  switch (step.kind) {
    case 'first':
      return t.step.first;
    case 'up':
      return bodyweight && step.from === 0
        ? t.step.upBodyweight
        : t.step.up(kg(step.weightKg));
    case 'reps':
      return t.step.reps(kg(step.weightKg));
    case 'down':
      return t.step.down(kg(step.weightKg));
    case 'closer':
      return t.step.closer(kg(step.weightKg));
  }
}

export interface Summary {
  sets: number;
  volumeKg: number;
  exercises: number;
}

export function summarize(sets: (SetLike & { exerciseId: string })[]): Summary {
  const done = sets.filter((s) => s.done);
  return {
    sets: done.length,
    volumeKg: done.reduce((sum, s) => sum + (s.weightKg ?? 0) * (s.reps ?? 0), 0),
    exercises: new Set(done.map((s) => s.exerciseId)).size,
  };
}

// sets actually done per primary muscle, biggest first. The routine editor counts what's planned;
// this counts what happened, so a skipped exercise or an extra set shows up in the week
export function doneSetsPerMuscle(
  sets: (Pick<SetLike, 'done'> & { exerciseId: string })[],
  primaryOf: (exerciseId: string) => string[] | undefined,
): [string, number][] {
  const count = new Map<string, number>();
  for (const s of sets) {
    if (!s.done) continue;
    for (const muscle of primaryOf(s.exerciseId) ?? []) count.set(muscle, (count.get(muscle) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// volume against the last time this workout was done, in whole percent: +6 means 6% more kg moved.
// null when there's nothing to compare (first time, or a bodyweight-only day with 0 kg)
export function volumeChange(now: Summary, before: Summary | null | undefined) {
  if (!before || before.volumeKg <= 0 || now.volumeKg <= 0) return null;
  return Math.round(((now.volumeKg - before.volumeKg) / before.volumeKg) * 100);
}

export function durationLabel(ms: number) {
  const minutes = Math.max(0, Math.round(ms / 60000));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}`;
}

export const dateLabel = (ms: number) =>
  new Date(ms).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });

export const clockLabel = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// Epley; only to compare sessions of the same exercise on the chart, not a real max
export const estimatedMax = (weightKg: number, reps: number, rir = 0) => weightKg * (1 + (reps + rir) / 30);

// what was lifted, not what was left in the tank: 82 x 8 beats 80 x 8 even if that one had a rep to spare
export const setEstimate = (s: Pick<SetLike, 'weightKg' | 'reps'>) => estimatedMax(s.weightKg ?? 0, s.reps ?? 0);
const estimate = setEstimate;

// the same formula backwards: from the best set, about how much for other rep counts, to pick
// a weight when the routine changes the range. Rounded down to half a kilo, never up (the
// tiny nudge keeps 79.99999 from the float math as 80)
export function weightsForReps(maxKg: number, reps = [3, 5, 8, 10, 12]) {
  return reps.map((r) => ({ reps: r, weightKg: Math.floor((maxKg / (1 + r / 30)) * 2 + 1e-9) / 2 }));
}

// the best set of each session, oldest first. When the best one is 4 or more sessions back,
// the exercise is stuck: same weight, same reps, week after week. Matching the record again
// doesn't count as moving, it has to beat it
export const STUCK_AFTER = 4;

export function stuckSince(bestPerSession: { date: number; value: number }[]) {
  const weighted = bestPerSession.filter((p) => p.value > 0);
  if (weighted.length <= STUCK_AFTER) return null;
  const top = weighted.reduce((best, p, i) => (p.value > weighted[best].value + 0.01 ? i : best), 0);
  const after = weighted.length - 1 - top;
  return after >= STUCK_AFTER ? { sessions: after, since: weighted[top].date } : null;
}

export interface Records<T extends SetLike = SetLike> {
  heaviest: T | null;
  best: T | null; // by estimated max, so 80 x 9 can beat 82 x 6
  mostReps: T | null;
}

// from the sets actually done, the source for anything that counts as a record
export function records<T extends SetLike>(sets: T[]): Records<T> {
  const done = sets.filter((s) => s.done && s.reps);
  const top = (score: (s: T) => number) =>
    done.reduce<T | null>((best, s) => (best === null || score(s) > score(best) ? s : best), null);
  return {
    heaviest: top((s) => (s.weightKg ?? 0) * 1000 + (s.reps ?? 0)),
    best: top(estimate),
    mostReps: top((s) => (s.reps ?? 0) * 1000 + (s.weightKg ?? 0)),
  };
}

// a set beats the record only by more than rounding, and only if there was a record to beat
export const isRecord = (set: SetLike, previous: SetLike | null) =>
  !!previous && set.done && !!set.reps && estimate(set) > estimate(previous) + 0.01;
