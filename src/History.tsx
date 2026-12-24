import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type PointerEvent } from 'react'
import { db } from './db'
import { dayText, formatSet, setsWord } from './logic'
import { bests, metrics, recordIds, series, type Metric, type Point } from './stats'
import type { WorkoutSet } from './types'
import { Chips, Sheet } from './ui'

/** История одного упражнения: рекорды, график, все подходы по дням */
export function HistorySheet({ exerciseId, onClose }: { exerciseId: string; onClose: () => void }) {
  const data = useLiveQuery(async () => ({
    e: await db.exercises.get(exerciseId), sets: await db.sets.where('exerciseId').equals(exerciseId).sortBy('createdAt'),
  }), [exerciseId])
  const [metric, setMetric] = useState('')
  if (!data?.e) return null
  const { e, sets } = data
  const records = recordIds(e, sets)
  const list = metrics(e, sets)
  const m = list.find((x) => x.key === metric) ?? list[0]
  const days = new Map<string, WorkoutSet[]>()
  for (const s of [...sets].reverse()) days.set(s.workoutId, [s, ...(days.get(s.workoutId) ?? [])])
  return (
    <Sheet title={e.name} onClose={onClose}>
      {e.hint && <p className="muted">{e.hint}</p>}
      {!sets.length && <p className="empty">Записей пока нет. Результаты появятся после первого подхода.</p>}
      {sets.length > 0 && <>
        <div className="bests">{bests(e, sets).map((b) => (
          <div key={b.label} className="card"><span className="label">{b.label}</span><strong className="past">{formatSet(b.set, e)}</strong><small>{dayText(b.set.createdAt)}</small></div>
        ))}</div>
        <h3>Лучший результат за тренировку</h3>
        {list.length > 1 && <Chips options={Object.fromEntries(list.map((x) => [x.key, x.label]))} order={list.map((x) => x.key)} selected={[m.key]} onToggle={setMetric} />}
        <Chart key={m.key} metric={m} points={series(m, sets)} />
        <h3>Все записи</h3>
        <ul className="list">{[...days].map(([id, day]) => (
          <li key={id} className="card row"><small>{dayText(day[0].createdAt)}, {setsWord(day.length)}</small>
            <strong>{day.map((s) => formatSet(s, e)).join(', ')}</strong>
            {day.some((s) => records.has(s.id)) && <span className="badge">Рекорд</span>}</li>
        ))}</ul>
      </>}
    </Sheet>
  )
}

const W = 340, H = 180, L = 12, R = 12, T = 28, B = 38
/** Простой график: линия и точки. Касание показывает дату и результат */
function Chart({ metric, points }: { metric: Metric; points: Point[] }) {
  const [picked, setPicked] = useState(points.length - 1)
  if (points.length < 2) return <p className="muted">График появится после второй тренировки с этим упражнением.</p>
  const cur = Math.min(picked, points.length - 1)
  const lo = Math.min(...points.map((p) => p.v)), hi = Math.max(...points.map((p) => p.v))
  const from = points[0].t, to = points.at(-1)!.t
  const x = (p: Point) => L + ((p.t - from) / (to - from || 1)) * (W - L - R)
  const y = (v: number) => (hi === lo ? (T + H - B) / 2 : H - B - 8 - ((v - lo) / (hi - lo)) * (H - B - T - 16))
  const pick = (ev: PointerEvent<SVGSVGElement>) => {
    const box = ev.currentTarget.getBoundingClientRect()
    const px = ((ev.clientX - box.left) / box.width) * W
    setPicked(points.reduce((best, p, i) => (Math.abs(x(p) - px) < Math.abs(x(points[best]) - px) ? i : best), 0))
  }
  const p = points[cur]
  return (
    <figure className="chart">
      <figcaption><strong>{metric.format(p.v)}</strong> <span className="muted">{dayText(p.t)}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${metric.label}: от ${metric.format(points[0].v)} до ${metric.format(points.at(-1)!.v)}, лучший результат ${metric.format(hi)}`}
        onPointerDown={pick} onPointerMove={pick}>
        {[...new Set([lo, hi])].map((v) => (
          <g key={v}><line className="grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} />
            <text x={L} y={v === hi ? y(v) - 8 : y(v) + 16}>{metric.format(v)}</text></g>
        ))}
        <line className="cross" x1={x(p)} x2={x(p)} y1={T - 8} y2={H - B} />
        <polyline points={points.map((q) => `${x(q)},${y(q.v)}`).join(' ')} />
        {points.map((q, i) => (points.length <= 25 || i === cur) && <circle key={q.t} cx={x(q)} cy={y(q.v)} r={i === cur ? 6 : 4} />)}
        <text x={L} y={H - 4}>{dayText(from)}</text>
        <text x={W - R} y={H - 4} textAnchor="end">{dayText(to)}</text>
      </svg>
    </figure>
  )
}
