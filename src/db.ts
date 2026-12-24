import Dexie, { type Table } from 'dexie'
import { MAIN_MUSCLES } from './labels'
import { finishTime } from './logic'
import { SEED, upgradeMuscles } from './seed'
import type { Exercise, Mode, Place, Rest, Settings, SetValues, Workout, WorkoutSet } from './types'

export const DEFAULT_SETTINGS: Settings = {
  weeklyTarget: 6,
  targets: MAIN_MUSCLES,
  restSeconds: 90,
  backupEveryDays: 7,
  lastBackupAt: null,
  mode: 'live',
  place: 'home',
  equipment: {
    home: ['dumbbell', 'kettlebell', 'band', 'pullup', 'bench'],
    outdoor: ['pullup', 'dips', 'bench', 'band'],
    gym: ['dumbbell', 'kettlebell', 'band', 'pullup', 'dips', 'bench', 'barbell', 'machine'],
  },
  soundInSilentMode: false,
}

class TrackerDB extends Dexie {
  exercises!: Table<Exercise, string>
  workouts!: Table<Workout, string>
  sets!: Table<WorkoutSet, string>
  kv!: Table<{ key: string; value: unknown }, string>
  constructor() {
    super('workout-tracker')
    // Новую структуру добавлять только как version(2) с upgrade: старые данные при этом сохраняются
    this.version(1).stores({
      exercises: 'id',
      workouts: 'id, startedAt',
      sets: 'id, workoutId, exerciseId, createdAt',
      kv: 'key',
    })
    this.version(2).stores({}).upgrade(async (tx) => {
      await tx.table('workouts').toCollection().modify((w) => { w.mode ??= 'live'; w.minutes ??= 0 })
      await tx.table('exercises').toCollection().modify((e, ref) => { ref.value = upgradeMuscles(e) })
    })
    this.version(3).stores({}).upgrade((tx) => tx.table('exercises').toCollection().modify((e, ref) => { ref.value = upgradeMuscles(e) }))
  }
}
export const db = new TrackerDB()

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10)

/** Добавляет недостающие встроенные упражнения и не трогает уже имеющиеся (в том числе изменённые) */
export async function seedMissing() {
  await db.transaction('rw', db.exercises, async () => {
    const have = new Set(await db.exercises.toCollection().primaryKeys())
    await db.exercises.bulkAdd(SEED.filter((e) => !have.has(e.id)))
  })
}

export async function getSettings(): Promise<Settings> {
  const saved = (await db.kv.get('settings'))?.value as Partial<Settings> | undefined
  return { ...DEFAULT_SETTINGS, ...saved }
}
export const updateSettings = (patch: Partial<Settings>) =>
  db.transaction('rw', db.kv, async () => {
    await db.kv.put({ key: 'settings', value: { ...(await getSettings()), ...patch } })
  })

export const getActive = async () => (await db.workouts.filter((w) => w.finishedAt === null).first()) ?? null

export interface When { mode: Mode; startedAt: number; minutes: number }
export const startWorkout = (place: Place, when: When = { mode: 'live', startedAt: Date.now(), minutes: 0 }) =>
  db.transaction('rw', db.workouts, async () => {
    if (await getActive()) return
    await db.workouts.add({
      id: uid(), ...when, finishedAt: null, place, note: '', exerciseIds: [], currentExerciseId: null,
    })
  })

/** Меняет дату и длительность. Время подходов сдвигается вместе с тренировкой */
export const changeWhen = (workoutId: string, startedAt: number, minutes: number) =>
  db.transaction('rw', db.workouts, db.sets, db.kv, async () => {
    const w = await db.workouts.get(workoutId)
    if (!w) return
    const sets = await db.sets.where('workoutId').equals(workoutId).sortBy('createdAt')
    if (w.finishedAt === null) {
      // Незаконченная тренировка переходит в режим «заполняю после»
      await db.sets.bulkPut(sets.map((s, i) => ({ ...s, createdAt: startedAt + (i + 1) * 1000 })))
      await db.workouts.update(workoutId, { mode: 'after', startedAt, minutes })
      await stopRest()
    } else {
      await db.sets.bulkPut(sets.map((s) => ({ ...s, createdAt: s.createdAt + startedAt - w.startedAt })))
      await db.workouts.update(workoutId, { startedAt, minutes, finishedAt: startedAt + minutes * 60_000 })
    }
  })

/** Удаляет своё упражнение вместе с его подходами. Законченные тренировки, где больше ничего нет, тоже удаляются */
export const deleteExercise = (id: string) =>
  db.transaction('rw', db.exercises, db.workouts, db.sets, async () => {
    if (!isCustom(id)) throw new Error('Встроенные упражнения не удаляются')
    await db.sets.where('exerciseId').equals(id).delete()
    await db.exercises.delete(id)
    for (const w of await db.workouts.filter((x) => x.exerciseIds.includes(id)).toArray()) {
      const left = w.exerciseIds.filter((x) => x !== id)
      if (!left.length && w.finishedAt !== null) await db.workouts.delete(w.id)
      else await db.workouts.update(w.id, { exerciseIds: left, currentExerciseId: w.currentExerciseId === id ? null : w.currentExerciseId })
    }
  })
export const deleteWorkout = (id: string) =>
  db.transaction('rw', db.workouts, db.sets, async () => {
    await db.sets.where('workoutId').equals(id).delete()
    await db.workouts.delete(id)
  })
/** Удаляет подход. Из законченной тренировки уходит и опустевшее упражнение, а пустая тренировка удаляется */
export const deleteSet = (id: string) =>
  db.transaction('rw', db.workouts, db.sets, async () => {
    const s = await db.sets.get(id)
    if (!s) return
    await db.sets.delete(id)
    const w = await db.workouts.get(s.workoutId)
    if (!w || w.finishedAt === null) return
    const left = await db.sets.where('workoutId').equals(w.id).toArray()
    if (!left.length) await db.workouts.delete(w.id)
    else await db.workouts.update(w.id, { exerciseIds: w.exerciseIds.filter((x) => left.some((y) => y.exerciseId === x)) })
  })
export const isCustom = (id: string) => id.startsWith('my-')

/** Сохраняет упражнение. fillWeight дописывает вес в старые подходы без веса, когда тип записи стал «с весом» */
export const saveExercise = (e: Exercise, fillWeight: number | null) =>
  db.transaction('rw', db.exercises, db.sets, async () => {
    await db.exercises.put(e)
    if (fillWeight !== null) await db.sets.where('exerciseId').equals(e.id).modify((s) => { s.weight ??= fillWeight })
  })

export const openExercise = (workoutId: string, exerciseId: string | null) =>
  db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(workoutId)
    if (!w) return
    const add = exerciseId !== null && !w.exerciseIds.includes(exerciseId)
    await db.workouts.update(workoutId, {
      currentExerciseId: exerciseId,
      exerciseIds: add ? [...w.exerciseIds, exerciseId] : w.exerciseIds,
    })
  })

export const removeExercise = (workoutId: string, exerciseId: string) =>
  db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(workoutId)
    if (w) await db.workouts.update(workoutId, {
      currentExerciseId: null, exerciseIds: w.exerciseIds.filter((x) => x !== exerciseId),
    })
  })

export const getRest = async () => ((await db.kv.get('rest'))?.value as Rest | undefined) ?? null
export const startRest = (seconds: number) =>
  db.kv.put({ key: 'rest', value: { endsAt: Date.now() + seconds * 1000, duration: seconds } satisfies Rest })
export const stopRest = () => db.kv.delete('rest')
export const shiftRest = (delta: number) =>
  db.transaction('rw', db.kv, async () => {
    const r = await getRest()
    if (!r) return
    const endsAt = Math.max(Date.now(), r.endsAt) + delta * 1000
    if (endsAt <= Date.now()) await stopRest()
    else await db.kv.put({ key: 'rest', value: { endsAt, duration: Math.max(1, r.duration + delta) } })
  })

/** Подход и таймер отдыха сохраняются вместе. При записи после тренировки таймер не нужен */
export const addSet = (workoutId: string, exerciseId: string, v: SetValues) =>
  db.transaction('rw', db.workouts, db.sets, db.kv, async () => {
    const w = await db.workouts.get(workoutId)
    if (!w) throw new Error('Тренировка не найдена')
    let createdAt = Date.now()
    if (w.mode === 'after') {
      const last = (await db.sets.where('workoutId').equals(workoutId).sortBy('createdAt')).at(-1)
      createdAt = (last?.createdAt ?? w.startedAt) + 1000
    }
    const id = uid()
    await db.sets.add({ id, workoutId, exerciseId, createdAt, ...v })
    if (w.mode === 'live') await startRest((await getSettings()).restSeconds)
    return id
  })

/** Пустая тренировка не сохраняется в историю */
export const finishWorkout = (workoutId: string, note: string) =>
  db.transaction('rw', db.workouts, db.sets, db.kv, async () => {
    const w = await db.workouts.get(workoutId)
    if (!w) return
    const sets = await db.sets.where('workoutId').equals(workoutId).toArray()
    await stopRest()
    if (!sets.length) return void (await db.workouts.delete(workoutId))
    const used = new Set(sets.map((s) => s.exerciseId))
    await db.workouts.update(workoutId, {
      finishedAt: finishTime(w, sets, Date.now()), note: note.trim(), currentExerciseId: null,
      exerciseIds: w.exerciseIds.filter((id) => used.has(id)),
    })
  })
