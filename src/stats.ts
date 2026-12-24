import { BANDS, MUSCLES, PLACES, keys } from './labels'
import { clock, formatSet, num } from './logic'
import type { Equipment, Exercise, Muscle, Place, SetValues, Workout, WorkoutSet } from './types'

/* Рекорды, баланс и графики всегда считаются из подходов и нигде не хранятся: исправили подход, и всё пересчиталось */

const byTime = (a: WorkoutSet, b: WorkoutSet) => a.createdAt - b.createdAt
const amount = (s: SetValues) => s.seconds ?? s.reps ?? 0

// ---------- Дни ----------
export const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0)
/** Сдвиг по календарю, а не по 24 часа: верно и при переводе часов */
export function addDays(t: number, days: number): number {
  const d = new Date(t)
  d.setDate(d.getDate() + days)
  return d.getTime()
}
export const daysBetween = (from: number, to: number) => Math.round((startOfDay(to) - startOfDay(from)) / 86400_000)
export const dayKey = (t: number) => startOfDay(t)

/** Недели месяца с понедельника; null: клетка вне месяца */
export function monthGrid(year: number, month: number): (number | null)[] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7
  const days = new Date(year, month + 1, 0).getDate()
  return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => new Date(year, month, i + 1).getTime())]
}

// ---------- Рекорды ----------
/**
 * Подходы одного упражнения, которые в свой момент были рекордом.
 * Вес: больше веса или больше повторений (секунд) с уже знакомым весом. Резинка: больше повторений с той же резинкой.
 * Без веса: больше повторений или секунд. Самый первый подход рекордом не считается.
 */
export function recordIds(e: Pick<Exercise, 'type'>, sets: WorkoutSet[]): Set<string> {
  const out = new Set<string>()
  const best = new Map<number, number>() // вес или уровень резинки -> лучшее число повторений или секунд
  for (const s of [...sets].sort(byTime)) {
    const level = e.type === 'band' ? s.band ?? 0 : s.weight ?? 0
    const a = amount(s)
    const known = best.get(level)
    if (best.size) {
      if (e.type === 'band') {
        if (known !== undefined && a > known) out.add(s.id)
      } else {
        // Тот же результат с большим весом сильнее, поэтому сравниваем и с более тяжёлыми подходами
        const heavier = Math.max(...[...best].filter(([l]) => l >= level).map(([, x]) => x))
        if (level > Math.max(...best.keys()) || (known !== undefined && a > heavier)) out.add(s.id)
      }
    }
    best.set(level, Math.max(known ?? 0, a))
  }
  return out
}

export interface Best { label: string; set: WorkoutSet }
/** Лучшие результаты упражнения для показа */
export function bests(e: Pick<Exercise, 'type'>, sets: WorkoutSet[]): Best[] {
  if (!sets.length) return []
  const top = (list: WorkoutSet[], ...by: ((s: WorkoutSet) => number)[]) =>
    [...list].sort((a, b) => by.reduce((d, f) => d || f(b) - f(a), 0) || byTime(a, b))[0]
  const weight = (s: WorkoutSet) => s.weight ?? 0
  const time = e.type === 'time' || e.type === 'weighttime'
  const most: Best = { label: time ? 'Самое долгое время' : 'Больше всего повторений', set: top(sets, amount, weight) }
  if (e.type === 'band') {
    return [...new Set(sets.map((s) => s.band))].sort((a, b) => (b ?? 0) - (a ?? 0))
      .map((band) => ({ label: `Резинка: ${(BANDS[band ?? 0] ?? '').toLowerCase()}`, set: top(sets.filter((s) => s.band === band), amount) }))
  }
  return sets.some((s) => weight(s) > 0)
    ? [{ label: e.type === 'bodyweight' ? 'Наибольшее отягощение' : 'Наибольший вес', set: top(sets, weight, amount) }, most]
    : [most]
}

// ---------- График ----------
export interface Metric { key: string; label: string; value: (s: WorkoutSet) => number | null; format: (n: number) => string }
export function metrics(e: Pick<Exercise, 'type'>, sets: WorkoutSet[]): Metric[] {
  const reps: Metric = { key: 'reps', label: 'Повторения', value: (s) => s.reps, format: (n) => `${n} повт.` }
  const time: Metric = { key: 'time', label: 'Время', value: (s) => s.seconds, format: clock }
  const weight: Metric = { key: 'weight', label: e.type === 'bodyweight' ? 'Отягощение' : 'Вес', value: (s) => s.weight ?? 0, format: (n) => `${num(n)} кг` }
  if (e.type === 'weight') return [weight, reps]
  if (e.type === 'weighttime') return [weight, time]
  if (e.type === 'time') return [time]
  if (e.type === 'bodyweight') return sets.some((s) => s.weight) ? [reps, weight] : [reps]
  // Повторения с разными резинками сравнивать нельзя, поэтому у каждой свой график
  const levels = [...new Set([...sets].sort(byTime).reverse().map((s) => s.band ?? 0))]
  return levels.map((l) => ({ ...reps, key: `band${l}`, label: BANDS[l] ?? 'Резинка', value: (s) => (s.band === l ? s.reps : null) }))
}
export interface Point { t: number; v: number }
/** Лучший результат каждой тренировки, по порядку */
export function series(m: Metric, sets: WorkoutSet[]): Point[] {
  const out = new Map<string, Point>()
  for (const s of [...sets].sort(byTime)) {
    const v = m.value(s)
    if (v === null) continue
    const p = out.get(s.workoutId)
    if (!p) out.set(s.workoutId, { t: s.createdAt, v })
    else p.v = Math.max(p.v, v)
  }
  return [...out.values()]
}

// ---------- Баланс мышц ----------
export const LONG_DAYS = 10
export const READY_DAYS = 14
export type Status = 'ok' | 'low' | 'long'
export interface MuscleRow { week: number; month: number; last: number | null; status: Status }
export interface Balance { ready: boolean; readyAt: number | null; rows: Record<Muscle, MuscleRow> }

/** Подход даёт 1 основной мышце и 0,5 вспомогательной. Неделя и 28 дней считаются вместе с сегодняшним днём */
export function balance(sets: WorkoutSet[], exercises: Exercise[], target: number, now: number): Balance {
  const rows = Object.fromEntries(keys(MUSCLES).map((m) => [m, { week: 0, month: 0, last: null, status: 'low' }])) as unknown as Record<Muscle, MuscleRow>
  const byId = new Map(exercises.map((e) => [e.id, e]))
  const today = startOfDay(now)
  const week = addDays(today, -6), month = addDays(today, -27)
  let first: number | null = null
  for (const s of sets) {
    const e = byId.get(s.exerciseId)
    if (!e || s.createdAt > now) continue
    first = Math.min(first ?? s.createdAt, s.createdAt)
    const add = (m: Muscle, x: number) => {
      const r = rows[m]
      if (s.createdAt >= week) r.week += x
      if (s.createdAt >= month) r.month += x
      r.last = Math.max(r.last ?? 0, s.createdAt)
    }
    e.primary.forEach((m) => add(m, 1))
    e.secondary.forEach((m) => add(m, 0.5))
  }
  for (const r of Object.values(rows)) {
    r.status = r.last === null || daysBetween(r.last, now) >= LONG_DAYS ? 'long' : r.week >= target ? 'ok' : 'low'
  }
  const readyAt = first === null ? null : addDays(startOfDay(first), READY_DAYS)
  return { ready: readyAt !== null && today >= readyAt, readyAt, rows }
}

/** Отстающие группы: сначала давно забытые, затем те, где меньше всего подходов */
export const lagging = (b: Balance, targets: Muscle[]): Muscle[] =>
  b.ready ? targets.filter((m) => b.rows[m].status !== 'ok').sort((x, y) =>
    Number(b.rows[y].status === 'long') - Number(b.rows[x].status === 'long') || b.rows[x].week - b.rows[y].week || b.rows[x].month - b.rows[y].month) : []

/** До трёх упражнений на мышцу для этого места и инвентаря: сначала знакомые, затем новые */
export function suggest(m: Muscle, exercises: Exercise[], place: Place, mine: Equipment[], sets: WorkoutSet[]): Exercise[] {
  const done = new Set(sets.map((s) => s.exerciseId))
  const rank = (e: Exercise) => (e.primary.includes(m) ? 0 : 2) + (done.has(e.id) ? 0 : 1)
  return exercises
    .filter((e) => !e.hidden && e.places.includes(place) && e.equipment.every((q) => q === 'none' || mine.includes(q)))
    .filter((e) => e.primary.includes(m) || e.secondary.includes(m))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'ru'))
    .slice(0, 3)
}

// ---------- Таблица CSV ----------
/** Точка с запятой, запятая в дробях и метка BOM: так файл сразу правильно открывается в русском Excel */
export function toCsv(workouts: Workout[], sets: WorkoutSet[], exercises: Exercise[]): string {
  const cell = (x: string | number | null) => {
    const t = x === null ? '' : typeof x === 'number' ? num(x) : x
    return /[;"\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t
  }
  const pad = (n: number) => String(n).padStart(2, '0')
  const byId = new Map(exercises.map((e) => [e.id, e]))
  const lines: (string | number | null)[][] = [[
    'Дата', 'Начало', 'Минут', 'Место', 'Упражнение', 'Подход', 'Вес, кг', 'Чей вес', 'Повторения', 'Секунды', 'Резинка', 'На каждую сторону', 'Запись', 'Заметка',
  ]]
  for (const w of [...workouts].sort((a, b) => a.startedAt - b.startedAt)) {
    const d = new Date(w.startedAt)
    const count = new Map<string, number>()
    for (const s of sets.filter((x) => x.workoutId === w.id).sort(byTime)) {
      const e = byId.get(s.exerciseId)
      if (!e) continue
      const n = (count.get(e.id) ?? 0) + 1
      count.set(e.id, n)
      const minutes = w.finishedAt === null ? 0 : Math.round((w.finishedAt - w.startedAt) / 60_000)
      lines.push([
        `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`, `${pad(d.getHours())}:${pad(d.getMinutes())}`, minutes || null,
        PLACES[w.place], e.name, n, s.weight, s.weight === null ? null : e.weightMeaning === 'one' ? 'одной гантели' : e.weightMeaning === 'both' ? 'двух гантелей' : null,
        s.reps, s.seconds, s.band === null ? null : BANDS[s.band] ?? null, e.perSide ? 'да' : null, formatSet(s, e), w.note,
      ])
    }
  }
  return '\uFEFF' + lines.map((l) => l.map(cell).join(';')).join('\r\n') + '\r\n'
}
