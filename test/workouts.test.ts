import { describe, expect, it } from 'vitest';
import {
  clockLabel, durationLabel, estimatedMax, weightsForReps, formatKg, formatSet, incrementFor, isRecord, nextStep, parseNumber, parseWeight, platesPerSide, records, stepText, warmUps,
  summarize, volumeChange, doneSetsPerMuscle, stuckSince,
} from '../src/lib/workouts';

const set = (weightKg: number | null, reps: number | null, rir: number | null = 1, done = true) => ({ weightKg, reps, rir, done });
const range = { repMin: 5, repMax: 9 };

describe('weights for other reps', () => {
  it('goes back from the best set, rounded down to half a kilo', () => {
    const max = estimatedMax(80, 8);
    const table = weightsForReps(max);
    expect(table.map((w) => w.reps)).toEqual([3, 5, 8, 10, 12]);
    // the reps of the best set give its own weight back
    expect(table.find((w) => w.reps === 8)!.weightKg).toBe(80);
    expect(table.find((w) => w.reps === 5)!.weightKg).toBe(86.5);
    expect(table.find((w) => w.reps === 12)!.weightKg).toBe(72);
    expect(weightsForReps(max, [1])).toEqual([{ reps: 1, weightKg: 98 }]);
  });
});

describe('typing numbers', () => {
  it('takes a comma or a dot', () => {
    expect(parseNumber('82,5')).toBe(82.5);
    expect(parseNumber(' 80 ')).toBe(80);
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('82,5 kg')).toBe(82.5);
    expect(parseNumber('10x')).toBe(10);
    expect(parseNumber('8 reps')).toBe(8);
    expect(parseNumber('kg')).toBeNull();
    expect(parseNumber('-5')).toBeNull();
  });

  it('says which plates go on each side of the bar', () => {
    expect(platesPerSide(70)).toEqual([25]);
    expect(platesPerSide(85)).toEqual([25, 5, 2.5]);
    expect(platesPerSide(102.5)).toEqual([25, 15, 1.25]);
    expect(platesPerSide(20)).toEqual([]);
    expect(platesPerSide(15)).toBeNull();
    // 61 kg would need 0.5 kg plates
    expect(platesPerSide(61)).toBeNull();
  });

  it('suggests warm-up sets before a barbell weight', () => {
    expect(warmUps(100)).toEqual([
      { weightKg: 20, reps: 10 }, { weightKg: 50, reps: 5 }, { weightKg: 70, reps: 3 }, { weightKg: 85, reps: 2 },
    ]);
    // 50% of 45 rounds to 22.5 and 70% to 32.5; 85% would be 37.5
    expect(warmUps(45).map((w) => w.weightKg)).toEqual([20, 22.5, 32.5, 37.5]);
    // light enough to start on
    expect(warmUps(35)).toEqual([]);
  });

  it('a weight in pounds is kept in kg', () => {
    expect(parseWeight('45 lb')).toBe(20.4);
    expect(parseWeight('135lbs')).toBe(61.2);
    expect(parseWeight('22,5 libras')).toBe(10.2);
    expect(parseWeight('82,5 kg')).toBe(82.5);
    expect(parseWeight('lb')).toBeNull();
    expect(parseWeight('-10 lb')).toBeNull();
  });

  it('shows kilos the brazilian way', () => {
    expect(formatKg(82.5)).toBe('82,5');
    expect(formatKg(80)).toBe('80');
    expect(formatSet({ weightKg: 80, reps: 8, rir: 1 })).toBe('80 kg × 8 (RIR 1)');
    expect(formatSet({ weightKg: null, reps: 12, rir: null })).toBe('12 reps');
  });
});

describe('next step', () => {
  it('nothing logged yet', () => {
    expect(nextStep([], range, 2)).toEqual({ kind: 'first' });
    expect(nextStep([set(80, 8, 1, false)], range, 2)).toEqual({ kind: 'first' });
  });

  it('every set at the top of the range: go up', () => {
    expect(nextStep([set(80, 9), set(80, 9)], range, 2)).toEqual({ kind: 'up', weightKg: 82, from: 80 });
  });

  it('in the range: same weight, one more rep', () => {
    expect(nextStep([set(80, 9), set(80, 7)], range, 2)).toEqual({ kind: 'reps', weightKg: 80 });
  });

  it('below the range at failure: go down', () => {
    expect(nextStep([set(80, 4, 0), set(80, 3, 0)], range, 2)).toEqual({ kind: 'down', weightKg: 78 });
  });

  it('far from failure: get closer before anything else', () => {
    expect(nextStep([set(80, 7, 4), set(80, 6, 3)], range, 2)).toEqual({ kind: 'closer', weightKg: 80 });
  });

  it('a lighter back-off set does not hold the progression back', () => {
    expect(nextStep([set(80, 9), set(80, 9), set(60, 6)], range, 2)).toMatchObject({ kind: 'up', weightKg: 82 });
  });

  it('says it in plain words', () => {
    expect(stepText({ kind: 'up', weightKg: 82.5, from: 80 }, false)).toContain('sobe pra 82,5 kg');
    expect(stepText({ kind: 'up', weightKg: 2, from: 0 }, true)).toContain('carga extra');
    expect(stepText({ kind: 'reps', weightKg: 0 }, true)).toContain('peso do corpo');
  });

  it('jumps by what the gym has', () => {
    expect(incrementFor('machine')).toBe(5);
    expect(incrementFor('dumbbell')).toBe(2);
    expect(incrementFor('something new')).toBe(2);
  });
});

describe('summary', () => {
  it('counts only done sets', () => {
    const sets = [
      { exerciseId: 'a', ...set(80, 8) },
      { exerciseId: 'a', ...set(80, 7) },
      { exerciseId: 'b', ...set(20, 10, null, false) },
    ];
    expect(summarize(sets)).toEqual({ sets: 2, volumeKg: 1200, exercises: 1 });
  });

  it('compares volume with the last time, in whole percent', () => {
    const day = (volumeKg: number) => ({ sets: 6, volumeKg, exercises: 3 });
    expect(volumeChange(day(5300), day(5000))).toBe(6);
    expect(volumeChange(day(4500), day(5000))).toBe(-10);
    expect(volumeChange(day(5000), day(5000))).toBe(0);
    expect(volumeChange(day(5000), null)).toBeNull();
    expect(volumeChange(day(0), day(0))).toBeNull();
  });

  it('labels time', () => {
    expect(durationLabel(47 * 60000)).toBe('47 min');
    expect(durationLabel(75 * 60000)).toBe('1h15');
    expect(clockLabel(95000)).toBe('1:35');
    expect(clockLabel(-10)).toBe('0:00');
  });

  it('estimated max goes up with weight and with reps', () => {
    expect(estimatedMax(100, 8)).toBeGreaterThan(estimatedMax(100, 6));
    expect(estimatedMax(102, 6)).toBeGreaterThan(estimatedMax(100, 6));
  });
});

describe('stuck exercise', () => {
  const day = (n: number) => n * 24 * 60 * 60 * 1000;
  const run = (values: number[]) => values.map((value, i) => ({ date: day(i), value }));

  it('says how many workouts since the last better set', () => {
    expect(stuckSince(run([90, 95, 100, 98, 99, 97, 100]))).toEqual({ sessions: 4, since: day(2) });
    // matching the record is not beating it
    expect(stuckSince(run([100, 100, 100, 100, 100]))).toEqual({ sessions: 4, since: day(0) });
  });

  it('leaves it alone while it is still moving or there are few workouts', () => {
    expect(stuckSince(run([90, 95, 100, 98, 99, 101]))).toBeNull();
    expect(stuckSince(run([100, 98, 99, 97]))).toBeNull();
    // bodyweight exercises have no estimate to compare
    expect(stuckSince(run([0, 0, 0, 0, 0, 0]))).toBeNull();
  });
});

describe('records', () => {
  it('heaviest, best estimated set and most reps come from done sets only', () => {
    const sets = [set(80, 9, 0), set(82, 6, 0), set(60, 15, 0), set(100, 3, 0, false)];
    const r = records(sets);
    expect(r.heaviest).toMatchObject({ weightKg: 82, reps: 6 });
    expect(r.best).toMatchObject({ weightKg: 80, reps: 9 });
    expect(r.mostReps).toMatchObject({ weightKg: 60, reps: 15 });
  });

  it('nothing done, no records', () => {
    expect(records([])).toEqual({ heaviest: null, best: null, mostReps: null });
  });

  it('a set is a record only when it beats an existing one', () => {
    expect(isRecord(set(82, 9), set(80, 9))).toBe(true);
    expect(isRecord(set(80, 9), set(80, 9))).toBe(false);
    expect(isRecord(set(80, 9), null)).toBe(false);
    expect(isRecord(set(90, 9, 1, false), set(80, 9))).toBe(false);
  });
});

describe('sets per muscle in the week', () => {
  const primary: Record<string, string[]> = { bench: ['chest'], row: ['middle back', 'lats'], curl: ['biceps'] };
  const of = (id: string) => primary[id];
  const logged = (exerciseId: string, done = true) => ({ exerciseId, done });

  it('counts only the sets that were ticked, biggest first', () => {
    const sets = [logged('bench'), logged('bench'), logged('bench', false), logged('row'), logged('curl'), logged('curl'), logged('curl')];
    expect(doneSetsPerMuscle(sets, of)).toEqual([['biceps', 3], ['chest', 2], ['lats', 1], ['middle back', 1]]);
  });

  it('skips exercises it does not know yet', () => {
    expect(doneSetsPerMuscle([logged('mystery'), logged('bench')], of)).toEqual([['chest', 1]]);
    expect(doneSetsPerMuscle([], of)).toEqual([]);
  });
});
