import { backupFileName } from './backup';
import { db } from './db';
import { displayName, loadExercises } from './exercises';
import { lang, t } from './i18n';

// Excel in Portuguese splits columns on ; and reads 82,5 as a number. With commas it puts the
// whole line in one cell, so the file follows the language of the app
const separator = lang === 'pt' ? ';' : ',';

const number = (value: number | null) =>
  value === null ? '' : lang === 'pt' ? String(value).replace('.', ',') : String(value);

// notes and workout names are free text. One that starts with = + - @ would run as a formula
function field(text: string) {
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",;\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

const day = (time: number) => {
  const d = new Date(time);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// every set I finished, oldest first, one per line. The backup has the same data, but nobody
// opens a JSON to make a chart. A partner's sets stay out, they take theirs home
export async function setsAsCsv(): Promise<{ csv: string; count: number }> {
  const [workouts, sets, exercises] = await Promise.all([
    db.workouts.orderBy('startedAt').filter((w) => w.finishedAt !== null).toArray(),
    db.sets.filter((s) => s.done && !s.who).toArray(),
    loadExercises(),
  ]);
  const names = new Map(exercises.map((e) => [e.id, displayName(e)]));
  const lines = [t.backup.columns.join(separator)];
  for (const w of workouts) {
    const mine = sets.filter((s) => s.workoutId === w.id).sort((a, b) => a.slot - b.slot || a.id! - b.id!);
    const done = new Map<number, number>();
    for (const s of mine) {
      const n = (done.get(s.slot) ?? 0) + 1;
      done.set(s.slot, n);
      lines.push([
        day(w.startedAt), field(w.name), field(names.get(s.exerciseId) ?? s.exerciseId), String(n),
        number(s.weightKg), number(s.reps), number(s.rir), field(w.notes?.[s.slot] ?? ''),
      ].join(separator));
    }
  }
  // the BOM is what makes Excel read the accents right
  return { csv: `\uFEFF${lines.join('\r\n')}\r\n`, count: lines.length - 1 };
}

export const spreadsheetName = (date = new Date()) => backupFileName(date).replace('.json', '.csv');
