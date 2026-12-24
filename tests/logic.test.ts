import { describe, expect, it } from 'vitest'
import {
  backupDue, clock, draftValues, filterExercises, finishTime, formatSet, parseNum, plural, previousSets, restLeft, setProblem, shouldBeep, weightLabel,
} from '../src/logic'
import { MUSCLES, MUSCLE_SECTIONS, keys } from '../src/labels'
import { SEED } from '../src/seed'
import type { WorkoutSet } from '../src/types'

const set = (workoutId: string, createdAt: number, weight = 10, reps = 12): WorkoutSet =>
  ({ id: `${workoutId}${createdAt}`, workoutId, exerciseId: 'db-curl', createdAt, weight, reps, band: null, seconds: null })
const curl = SEED.find((e) => e.id === 'db-curl')!
const by = (id: string) => SEED.find((e) => e.id === id)!

describe('таймер', () => {
  const rest = { endsAt: 100_000, duration: 90 }
  it('остаток зависит только от времени окончания', () => {
    expect(restLeft(rest, 10_000)).toBe(90)
    expect(restLeft(rest, 99_001)).toBe(1)
    expect(restLeft(rest, 100_000)).toBe(0)
    expect(restLeft(rest, 500_000)).toBe(0)
  })
  it('сигналит один раз и не сигналит, если отдых давно закончился', () => {
    expect(shouldBeep(rest, 99_900, 100_150)).toBe(true)
    expect(shouldBeep(rest, 100_150, 100_400)).toBe(false)
    expect(shouldBeep(rest, 50_000, 160_000)).toBe(false)
  })
})

describe('прошлый раз и заполнение полей', () => {
  const all = [set('b', 20, 12), set('a', 1, 8), set('b', 21, 14), set('now', 30, 16)]
  const now = { id: 'now', startedAt: 25 }
  it('задним числом: не берёт более поздние тренировки', () => {
    expect(previousSets(all, { id: 'x', startedAt: 10 }).map((s) => s.weight)).toEqual([8])
  })
  it('берёт только последнюю из прошлых тренировок, по порядку', () => {
    expect(previousSets(all, now).map((s) => s.weight)).toEqual([12, 14])
    expect(previousSets([set('now', 1)], now)).toEqual([])
  })
  it('сначала сегодняшний последний подход, затем первый прошлого раза, затем начальные', () => {
    const prev = previousSets(all, now)
    expect(draftValues(curl, [set('now', 30, 16), set('now', 31, 18)], prev).weight).toBe(18)
    expect(draftValues(curl, [], prev).weight).toBe(12)
    expect(draftValues(curl, [], [])).toEqual({ weight: 0, reps: 10, band: null, seconds: null })
    expect(draftValues(by('bw-plank'), [], []).seconds).toBe(30)
  })
  it('не даёт записать пустой подход', () => {
    expect(setProblem(curl, { weight: 0, reps: 10, band: null, seconds: null })).toBe('Укажите вес')
    expect(setProblem(by('bw-pushup'), { weight: null, reps: 10, band: null, seconds: null })).toBeNull()
    expect(setProblem(by('bw-pushup'), { weight: null, reps: 0, band: null, seconds: null })).toBe('Укажите повторения')
  })
})

describe('подписи', () => {
  it('подходы разных типов', () => {
    expect(formatSet({ weight: 12.5, reps: 10, band: null, seconds: null }, by('db-row'))).toBe('12,5 кг × 10 на каждую')
    expect(formatSet({ weight: null, reps: 10, band: null, seconds: null }, by('bw-pushup'))).toBe('10 повт.')
    expect(formatSet({ weight: 5, reps: 8, band: null, seconds: null }, by('bar-pullup'))).toBe('+5 кг × 8')
    expect(formatSet({ weight: null, reps: 15, band: 3, seconds: null }, by('band-row'))).toBe('Средняя × 15')
    expect(formatSet({ weight: null, reps: null, band: null, seconds: 75 }, by('bw-side-plank'))).toBe('1:15 на каждую')
    expect(formatSet({ weight: 12, reps: null, band: null, seconds: 40 }, { type: 'weighttime', perSide: true })).toBe('12 кг × 0:40 на каждую')
    expect(setProblem({ type: 'weighttime' }, { weight: 0, reps: null, band: null, seconds: 40 })).toBe('Укажите вес')
    expect(weightLabel(curl)).toBe('Вес одной гантели, кг')
  })
  it('числа, время, склонения', () => {
    expect([parseNum('12,5'), parseNum('7.'), parseNum(''), parseNum('-3'), parseNum('abc')]).toEqual([12.5, 7, null, null, null])
    expect([clock(59), clock(3661)]).toEqual(['0:59', '1:01:01'])
    expect([1, 2, 5, 11, 21, 112].map((n) => plural(n, 'а', 'б', 'в'))).toEqual(['1 а', '2 б', '5 в', '11 в', '21 а', '112 в'])
  })
})

it('забытая тренировка заканчивается последним подходом', () => {
  const w = { id: 'a', startedAt: 1000, finishedAt: null, mode: 'live' as const, minutes: 0, place: 'home' as const, note: '', exerciseIds: [], currentExerciseId: null }
  expect(finishTime(w, [set('a', 5000)], 60_000)).toBe(60_000)
  expect(finishTime(w, [set('a', 5000)], 9 * 3600_000)).toBe(5000)
  expect(finishTime({ ...w, mode: 'after', minutes: 45 }, [], 9 * 3600_000)).toBe(1000 + 45 * 60_000)
})

it('напоминание о копии раз в неделю', () => {
  const day = 86400_000
  expect(backupDue(null, null, 7, 100 * day)).toBe(false)
  expect(backupDue(null, 10 * day, 7, 16 * day)).toBe(false)
  expect(backupDue(null, 10 * day, 7, 17 * day)).toBe(true)
  expect(backupDue(15 * day, 10 * day, 7, 17 * day)).toBe(false)
})

describe('база упражнений', () => {
  it('60-70 упражнений, без повторов, у всех заполнены поля', () => {
    expect(SEED.length).toBeGreaterThanOrEqual(60)
    expect(SEED.length).toBeLessThanOrEqual(70)
    expect(new Set(SEED.map((e) => e.id)).size).toBe(SEED.length)
    expect(new Set(SEED.map((e) => e.name)).size).toBe(SEED.length)
    for (const e of SEED) {
      expect(e.primary.length && e.places.length && e.equipment.length && e.hint.length, e.name).toBeTruthy()
      expect(e.primary.some((m) => e.secondary.includes(m)), e.name).toBe(false)
      if (e.type === 'weight' && e.equipment.includes('dumbbell')) expect(e.weightMeaning, e.name).not.toBeNull()
    }
  })
  it('каждая мышца есть в списке ровно один раз и у неё есть упражнение', () => {
    const listed = MUSCLE_SECTIONS.flatMap(([, m]) => m)
    expect([...listed].sort()).toEqual(keys(MUSCLES).sort())
    for (const m of listed) expect(SEED.some((e) => e.primary.includes(m)), m).toBe(true)
  })
  const f = { text: '', place: '' as const, equipment: '' as const, muscle: '' as const, showHidden: false }
  it('фильтры', () => {
    const mine = filterExercises(SEED, { ...f, equipment: 'mine' }, ['dumbbell'])
    expect(mine.map((e) => e.id)).toContain('db-curl')
    expect(mine.map((e) => e.id)).toContain('bw-pushup')
    expect(mine.map((e) => e.id)).not.toContain('db-bench') // нужна ещё скамья
    expect(filterExercises(SEED, { ...f, place: 'home' }, []).some((e) => e.id === 'dips')).toBe(false)
    expect(filterExercises(SEED, { ...f, muscle: 'chest' }, [])[0].primary).toContain('chest')
    expect(filterExercises([{ ...curl, hidden: true }], f, [])).toEqual([])
  })
})
