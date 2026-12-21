import { useLiveQuery } from 'dexie-react-hooks';
import { exerciseHistory } from '../lib/db';
import { t } from '../lib/i18n';
import { dateLabel, formatKg, formatSet, records, setEstimate, stuckSince, weightsForReps } from '../lib/workouts';

const W = 320;
const H = 120;
const PAD = 8;

// best set of each session as an estimated max, so 80x9 and 82x7 land on the same scale
function Chart({ points }: { points: { date: number; value: number }[] }) {
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => PAD + (i * (W - PAD * 2)) / Math.max(1, points.length - 1);
  const y = (v: number) => H - PAD - ((v - min) / span) * (H - PAD * 2);
  const line = points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ');

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.exercise.chartLabel}>
        <line x1={PAD} x2={W - PAD} y1={H - PAD} y2={H - PAD} stroke="currentColor" opacity="0.2" />
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2" />
        {points.map((p, i) => (
          <circle key={p.date} cx={x(i)} cy={y(p.value)} r="3" fill="currentColor" />
        ))}
      </svg>
      <figcaption>
        {t.exercise.chartCaption(formatKg(Math.round(values[0])), formatKg(Math.round(values[values.length - 1])))}
      </figcaption>
    </figure>
  );
}

export function ExerciseHistory({ exerciseId }: { exerciseId: string }) {
  const sessions = useLiveQuery(() => exerciseHistory(exerciseId), [exerciseId]);
  if (!sessions?.length) return null;

  const allPoints = [...sessions].reverse().map((s) => ({
    date: s.date,
    value: Math.max(...s.sets.map(setEstimate)),
  }));
  const points = allPoints.slice(-12);
  const stuck = stuckSince(allPoints);
  const weighted = points.some((p) => p.value > 0);
  const best = records(sessions.flatMap((s) => s.sets));

  return (
    <>
      <h3 className="similar-title">{t.records.title}</h3>
      <dl className="facts records">
        {weighted && best.heaviest && (
          <>
            <dt>{t.records.heaviest}</dt>
            <dd>{formatSet({ ...best.heaviest, rir: null })}</dd>
          </>
        )}
        {weighted && best.best && (
          <>
            <dt>{t.records.best}</dt>
            <dd>
              {formatSet({ ...best.best, rir: null })}{' '}
              <span className="muted">
                ({t.records.bestHint}: {formatKg(Math.round(setEstimate(best.best)))} kg)
              </span>
            </dd>
          </>
        )}
        {weighted && best.best && (
          <>
            <dt>{t.records.otherReps}</dt>
            <dd>
              {weightsForReps(setEstimate(best.best))
                .map((w) => `${w.reps} × ${formatKg(w.weightKg)}`)
                .join(' · ')}{' '}
              <span className="muted">({t.records.otherRepsHint})</span>
            </dd>
          </>
        )}
        {best.mostReps && (
          <>
            <dt>{t.records.reps}</dt>
            <dd>{formatSet({ ...best.mostReps, rir: null })}</dd>
          </>
        )}
      </dl>
      {stuck && <p className="muted stuck">{t.records.stuck(stuck.sessions, dateLabel(stuck.since))}</p>}

      <h3 className="similar-title">{t.exercise.history}</h3>
      {weighted && points.length > 1 && <Chart points={points} />}
      <ul className="list">
        {sessions.slice(0, 6).map((s) => (
          <li key={s.workoutId} className="slot">
            <a href={`#/historico/${s.workoutId}`}>{dateLabel(s.date)}</a>
            <p className="last">{s.sets.map(formatSet).join(' · ')}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
