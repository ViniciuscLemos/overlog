import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/lib/db';
import { setsAsCsv, spreadsheetName } from '../src/lib/spreadsheet';

beforeEach(async () => {
  await Promise.all([db.routines.clear(), db.workouts.clear(), db.sets.clear()]);
});

const at = (day: number) => new Date(2026, 11, day, 18).getTime();
const workout = async (name: string, day: number, more = {}) =>
  (await db.workouts.add({ routineId: null, name, plan: [], startedAt: at(day), finishedAt: at(day) + 1, ...more })) as number;
const set = (workoutId: number, weightKg: number | null, reps: number, more = {}) =>
  db.sets.add({ workoutId, exerciseId: 'my-own', slot: 0, weightKg, reps, rir: 1, done: true, doneAt: 1, ...more });

describe('the spreadsheet', () => {
  it('has one line per finished set, oldest workout first', async () => {
    const later = await workout('Upper 1', 20, { notes: { 0: 'ombro "estranho"; parei' } });
    const first = await workout('=Lower', 18);
    await set(later, 82.5, 8);
    await set(later, 82.5, 7, { rir: null });
    await set(first, null, 12);

    const { csv, count } = await setsAsCsv();
    expect(count).toBe(3);
    // the tests run in Portuguese: ; between columns and a comma in the weight
    expect(csv).toBe([
      '\uFEFFData;Treino;Exercício;Série;Kg;Reps;RIR;Nota',
      "2026-12-18;'=Lower;my-own;1;;12;1;",
      '2026-12-20;Upper 1;my-own;1;82,5;8;1;"ombro ""estranho""; parei"',
      '2026-12-20;Upper 1;my-own;2;82,5;7;;"ombro ""estranho""; parei"',
      '',
    ].join('\r\n'));
  });

  it('leaves out a partner, unchecked sets and the workout still open', async () => {
    const id = await workout('Upper 1', 20);
    await set(id, 60, 8, { who: 'Alex' });
    await set(id, 60, 8, { done: false });
    await set(await workout('Lower 1', 21, { finishedAt: null }), 100, 5);
    expect((await setsAsCsv()).count).toBe(0);
  });

  it('writes the exercise the way the app shows it', async () => {
    await set(await workout('Upper 1', 20), 80, 8, { exerciseId: 'bench-press' });
    const { csv } = await setsAsCsv();
    expect(csv).not.toContain('bench-press');
    expect(csv.toLowerCase()).toContain('supino');
  });

  it('is named with the date', () => {
    expect(spreadsheetName(new Date(2026, 11, 26))).toBe('overlog-2026-12-26.csv');
  });
});
