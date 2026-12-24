import { describe, expect, it } from 'vitest'
import { MAIN_MUSCLES } from '../src/labels'
import { SEED } from '../src/seed'
import { addDays, balance, bests, lagging, metrics, monthGrid, recordIds, series, suggest, toCsv } from '../src/stats'
import type { Exercise, SetValues, Workout, WorkoutSet } from '../src/types'

const by = (id: string) => SEED.find((e) => e.id === id)!
let n = 0
const set = (exerciseId: string, createdAt: number, v: Partial<SetValues>, workoutId = 'w'): WorkoutSet =>
  ({ id: `s${++n}`, workoutId, exerciseId, createdAt, weight: null, reps: null, band: null, seconds: null, ...v })
/** Номера подходов, ставших рекордами */
const records = (id: string, vs: Partial<SetValues>[]) => {
  const sets = vs.map((v, i) => set(id, i + 1, v))
  const r = recordIds(by(id), [...sets].reverse()) // порядок в базе не должен влиять
  return sets.flatMap((s, i) => (r.has(s.id) ? [i] : []))
}
const wr = (weight: number, reps: number) => ({ weight, reps })

describe('рекорды', () => {
  it('вес: больше веса или больше повторений с тем же весом', () => {
    expect(records('db-curl', [wr(10, 10), wr(10, 10), wr(10, 11), wr(12, 5), wr(12, 5), wr(11, 20)])).toEqual([2, 3])
  })
  it('вес: не рекорд, если с большим весом уже сделано столько же', () => {
    expect(records('db-curl', [wr(10, 8), wr(12, 12), wr(10, 12), wr(10, 13)])).toEqual([1, 3])
  })
  it('свой вес: пустое отягощение считается нулём', () => {
    expect(records('bar-pullup', [{ reps: 5 }, { reps: 6 }, { weight: 5, reps: 3 }, { weight: 0, reps: 6 }, { reps: 7 }])).toEqual([1, 2, 4])
  })
  it('резинка: только с той же резинкой', () => {
    expect(records('band-row', [{ band: 3, reps: 10 }, { band: 2, reps: 20 }, { band: 3, reps: 12 }, { band: 4, reps: 5 }])).toEqual([2])
  })
  it('время и вес + время', () => {
    expect(records('bw-plank', [{ seconds: 30 }, { seconds: 30 }, { seconds: 45 }])).toEqual([2])
    expect(records('kb-suitcase', [{ weight: 12, seconds: 40 }, { weight: 16, seconds: 20 }, { weight: 12, seconds: 50 }])).toEqual([1, 2])
  })
  it('первый подход и удалённый рекорд', () => {
    expect(records('db-curl', [wr(10, 10)])).toEqual([])
    expect(recordIds(by('db-curl'), [])).toEqual(new Set())
  })
  it('лучшие результаты', () => {
    const s = [wr(10, 15), wr(12, 8), wr(12, 9)].map((v, i) => set('db-curl', i, v))
    expect(bests(by('db-curl'), s).map((b) => b.set)).toEqual([s[2], s[0]])
    expect(bests(by('bar-pullup'), [set('bar-pullup', 1, { reps: 5 })])).toHaveLength(1)
    expect(bests(by('band-row'), [set('band-row', 1, { band: 2, reps: 5 }), set('band-row', 2, { band: 4, reps: 3 })]).map((b) => b.label))
      .toEqual(['Резинка: тяжёлая', 'Резинка: лёгкая'])
  })
})

it('график: лучший результат каждой тренировки', () => {
  const s = [set('db-curl', 5, wr(12, 6), 'b'), set('db-curl', 1, wr(10, 12), 'a'), set('db-curl', 2, wr(11, 8), 'a')]
  const [w, r] = metrics(by('db-curl'), s)
  expect(series(w, s)).toEqual([{ t: 1, v: 11 }, { t: 5, v: 12 }])
  expect(series(r, s).map((p) => p.v)).toEqual([12, 6])
  const b = [set('band-row', 1, { band: 3, reps: 10 }, 'a'), set('band-row', 2, { band: 4, reps: 6 }, 'b')]
  expect(metrics(by('band-row'), b).map((m) => series(m, b).length)).toEqual([1, 1])
})

describe('баланс мышц', () => {
  const now = new Date(2026, 11, 24, 20, 0).getTime()
  const ago = (days: number, h = 0) => addDays(now, -days) + h * 3600_000
  const press = (t: number, k = 1) => Array.from({ length: k }, () => set('db-bench', t, wr(10, 10)))
  it('основная 1, вспомогательная 0,5', () => {
    const r = balance(press(ago(0), 3), SEED, 6, now).rows
    expect([r.chest.week, r.triceps.week, r.shoulders.week, r.back.week]).toEqual([3, 1.5, 1.5, 0])
  })
  it('границы 7 и 28 дней идут по календарным дням', () => {
    const early = (d: number) => new Date(2026, 11, 24 - d, 0, 1).getTime()
    const late = (d: number) => new Date(2026, 11, 24 - d, 23, 59).getTime()
    const r = balance([...press(early(6)), ...press(late(7)), ...press(early(27)), ...press(late(28))], SEED, 6, now).rows.chest
    expect([r.week, r.month]).toEqual([1, 3])
  })
  it('меньше двух недель: никаких выводов', () => {
    const b = balance(press(ago(13)), SEED, 6, now)
    expect(b.ready).toBe(false)
    expect(lagging(b, MAIN_MUSCLES)).toEqual([])
    expect(new Date(b.readyAt!).getDate()).toBe(25)
    expect(balance(press(ago(14)), SEED, 6, now).ready).toBe(true)
    expect(balance([], SEED, 6, now)).toMatchObject({ ready: false, readyAt: null })
  })
  it('норма, мало, давно', () => {
    const b = balance([...press(ago(20)), ...press(ago(1), 6), set('db-curl', ago(10), wr(5, 5)), set('db-rdl', ago(9), wr(5, 5))], SEED, 6, now)
    expect([b.rows.chest.status, b.rows.triceps.status, b.rows.hams.status, b.rows.biceps.status, b.rows.calves.status])
      .toEqual(['ok', 'low', 'low', 'long', 'long'])
    const l = lagging(b, MAIN_MUSCLES)
    expect(l).not.toContain('chest')
    expect(l.indexOf('calves')).toBeLessThan(l.indexOf('hams'))
    expect(balance(press(ago(1), 6), SEED, 7, now).rows.chest.status).toBe('low') // своя норма
  })
  it('подсказки: место, инвентарь, скрытые, знакомые первыми', () => {
    const s = suggest('biceps', SEED, 'home', ['dumbbell'], [set('db-hammer', 1, wr(5, 5))])
    expect(s.length).toBeGreaterThanOrEqual(2)
    expect(s[0].id).toBe('db-hammer')
    expect(s.every((e) => e.equipment.every((q) => q === 'none' || q === 'dumbbell'))).toBe(true)
    const hidden: Exercise[] = SEED.map((e) => (e.id === 'db-hammer' ? { ...e, hidden: true } : e))
    expect(suggest('biceps', hidden, 'home', ['dumbbell'], []).map((e) => e.id)).not.toContain('db-hammer')
    expect(suggest('chest', SEED, 'outdoor', [], []).every((e) => e.places.includes('outdoor'))).toBe(true)
  })
  it('для каждой группы с нормой есть 2-3 упражнения дома с обычным инвентарём', () => {
    for (const m of MAIN_MUSCLES) expect(suggest(m, SEED, 'home', ['dumbbell', 'kettlebell', 'band', 'pullup', 'bench'], []).length, m).toBeGreaterThanOrEqual(2)
  })
})

it('календарь начинается с понедельника', () => {
  const g = monthGrid(2026, 11) // 1 декабря 2026: вторник
  expect(g.filter((x) => x === null)).toHaveLength(1)
  expect(g).toHaveLength(32)
  expect(monthGrid(2026, 1).filter((x) => x === null)).toHaveLength(6) // 1 февраля 2026: воскресенье
})

it('CSV: разделители, запятые, кавычки', () => {
  const w: Workout = { id: 'w', startedAt: new Date(2026, 11, 24, 17, 0).getTime(), finishedAt: new Date(2026, 11, 24, 18, 0).getTime(), mode: 'after', minutes: 60, place: 'home', note: 'спал; "плохо"', exerciseIds: ['db-curl'], currentExerciseId: null }
  const lines = toCsv([w], [set('db-curl', 2, wr(12.5, 8)), set('db-curl', 1, wr(10, 10))], SEED).split('\r\n')
  expect(lines[0].startsWith('\uFEFFДата;')).toBe(true)
  expect(lines[2]).toBe('24.12.2026;17:00;60;Дом;Сгибания с гантелями;2;12,5;одной гантели;8;;;;12,5 кг × 8;"спал; ""плохо"""')
  expect(lines).toHaveLength(4)
})
