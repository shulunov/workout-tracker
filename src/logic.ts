import { BANDS } from './labels'
import type { Equipment, Exercise, Muscle, Place, RecordType, Rest, SetValues, Workout, WorkoutSet } from './types'

export const num = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')

/** Число из поля ввода; принимает и запятую, и точку. null, если это не число */
export function parseNum(text: string): number | null {
  const t = text.trim().replace(',', '.')
  return /^\d+(\.\d*)?$|^\.\d+$/.test(t) ? Number(t) : null
}

export function clock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}

/** «24 декабря», для других лет с годом */
export const dayText = (t: number) => new Date(t).toLocaleDateString('ru-RU', {
  day: 'numeric', month: 'long', ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
})

/** «1 подход, 2 подхода, 5 подходов» */
export function plural(n: number, one: string, few: string, many: string): string {
  const a = n % 100, b = n % 10
  return `${n} ${a > 10 && a < 15 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many}`
}
export const setsWord = (n: number) => plural(n, 'подход', 'подхода', 'подходов')

export function formatSet(s: SetValues, e: Pick<Exercise, 'type' | 'perSide'>): string {
  const side = e.perSide ? ' на каждую' : ''
  if (s.seconds !== null) return (s.weight === null ? '' : `${num(s.weight)} кг × `) + clock(s.seconds) + side
  const reps = `${s.reps ?? 0}${side}`
  if (s.band !== null) return `${BANDS[s.band] ?? s.band} × ${reps}`
  if (s.weight === null) return `${reps} повт.`
  return `${e.type === 'bodyweight' ? '+' : ''}${num(s.weight)} кг × ${reps}`
}

/** Подпись поля веса: для гантелей всегда ясно, вес одной или двух */
export function weightLabel(e: Pick<Exercise, 'type' | 'weightMeaning'>): string {
  if (e.type === 'bodyweight') return 'Отягощение, кг'
  if (e.weightMeaning === 'one') return 'Вес одной гантели, кг'
  if (e.weightMeaning === 'both') return 'Вес двух гантелей вместе, кг'
  return 'Вес, кг'
}

/** Вес обязателен */
export const hasWeight = (t: RecordType) => t === 'weight' || t === 'weighttime'
export const hasTime = (t: RecordType) => t === 'time' || t === 'weighttime'

const byTime = (a: WorkoutSet, b: WorkoutSet) => a.createdAt - b.createdAt

/** Подходы упражнения из ближайшей тренировки до текущей. Учитывает тренировки, внесённые задним числом */
export function previousSets(all: WorkoutSet[], current: Pick<Workout, 'id' | 'startedAt'>): WorkoutSet[] {
  const past = all.filter((s) => s.workoutId !== current.id && s.createdAt <= current.startedAt).sort(byTime)
  const last = past.at(-1)
  return last ? past.filter((s) => s.workoutId === last.workoutId) : []
}

/** Чем заполнить поля: последний подход сегодня, иначе первый подход прошлого раза, иначе начальные значения */
export function draftValues(e: Exercise, today: WorkoutSet[], previous: WorkoutSet[]): SetValues {
  const src = [...today].sort(byTime).at(-1) ?? [...previous].sort(byTime)[0]
  if (src) return { weight: src.weight, reps: src.reps, band: src.band, seconds: src.seconds }
  return {
    weight: hasWeight(e.type) ? 0 : null,
    reps: hasTime(e.type) ? null : 10,
    band: e.type === 'band' ? 3 : null,
    seconds: hasTime(e.type) ? 30 : null,
  }
}

/** Причина, по которой подход нельзя сохранить, или null */
export function setProblem(e: Pick<Exercise, 'type'>, v: SetValues): string | null {
  if (hasWeight(e.type) && !((v.weight ?? 0) > 0)) return 'Укажите вес'
  if (hasTime(e.type)) return (v.seconds ?? 0) >= 1 ? null : 'Укажите время'
  return (v.reps ?? 0) >= 1 ? null : 'Укажите повторения'
}

/** Остаток отдыха считается от времени окончания, поэтому сворачивание его не сбивает */
export const restLeft = (rest: Rest, now: number) => Math.max(0, Math.ceil((rest.endsAt - now) / 1000))

/** Сигнал нужен, только если отдых закончился на глазах, а не пока приложение было свёрнуто */
export const shouldBeep = (rest: Rest, prevTick: number, now: number) =>
  prevTick < rest.endsAt && now >= rest.endsAt && now - rest.endsAt < 3000

const HOUR = 3600_000
/** Если тренировку забыли закончить, временем конца считается последний подход */
export function finishTime(w: Workout, sets: WorkoutSet[], now: number): number {
  if (w.mode === 'after') return w.startedAt + w.minutes * 60_000
  const last = Math.max(w.startedAt, ...sets.map((s) => s.createdAt))
  return now - last > HOUR ? last : now
}

export function backupDue(lastBackupAt: number | null, firstWorkoutAt: number | null, everyDays: number, now: number) {
  if (firstWorkoutAt === null) return false
  return now - (lastBackupAt ?? firstWorkoutAt) >= everyDays * 24 * HOUR
}

export interface Filter {
  text: string
  place: Place | ''
  equipment: Equipment | 'mine' | ''
  muscle: Muscle | ''
  showHidden: boolean
}
export function filterExercises(list: Exercise[], f: Filter, mine: Equipment[]): Exercise[] {
  const text = f.text.trim().toLowerCase().replaceAll('ё', 'е')
  return list
    .filter((e) => f.showHidden || !e.hidden)
    .filter((e) => !text || e.name.toLowerCase().replaceAll('ё', 'е').includes(text))
    .filter((e) => !f.place || e.places.includes(f.place))
    .filter((e) => !f.muscle || e.primary.includes(f.muscle) || e.secondary.includes(f.muscle))
    .filter((e) => {
      if (!f.equipment) return true
      // «Мой инвентарь»: есть всё, что нужно упражнению
      if (f.equipment === 'mine') return e.equipment.every((q) => q === 'none' || mine.includes(q))
      return e.equipment.includes(f.equipment)
    })
    .sort((a, b) => {
      // Сначала те, где выбранная мышца основная
      const m = f.muscle
      const d = m ? Number(b.primary.includes(m)) - Number(a.primary.includes(m)) : 0
      return d || a.name.localeCompare(b.name, 'ru')
    })
}
