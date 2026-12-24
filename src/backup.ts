import { DEFAULT_SETTINGS, db, getSettings, seedMissing, updateSettings } from './db'
import { BANDS, EQUIPMENT, MODES, MUSCLES, PLACES, TYPES } from './labels'
import { upgradeMuscles } from './seed'
import { toCsv } from './stats'
import type { Exercise, Settings, Workout, WorkoutSet } from './types'

export interface Backup {
  app: 'workout-tracker'
  version: 3
  exportedAt: number
  exercises: Exercise[]
  workouts: Workout[]
  sets: WorkoutSet[]
  settings: Settings
}

export const makeBackup = (): Promise<Backup> =>
  db.transaction('r', db.exercises, db.workouts, db.sets, db.kv, async () => ({
    app: 'workout-tracker', version: 3, exportedAt: Date.now(),
    exercises: await db.exercises.toArray(),
    workouts: await db.workouts.toArray(),
    sets: await db.sets.toArray(),
    settings: await getSettings(),
  }))

type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x)
const str = (x: unknown) => typeof x === 'string'
const id = (x: unknown) => typeof x === 'string' && x !== ''
const n = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0
const nn = (x: unknown) => x === null || n(x)
const bool = (x: unknown) => typeof x === 'boolean'
const inn = (o: object) => (x: unknown) => typeof x === 'string' && Object.hasOwn(o, x)
const arr = (f: (x: unknown) => boolean) => (x: unknown) => Array.isArray(x) && x.every(f)

const okExercise = (e: unknown) => isObj(e) && id(e.id) && str(e.name) && arr(inn(EQUIPMENT))(e.equipment) &&
  arr(inn(PLACES))(e.places) && arr(inn(MUSCLES))(e.primary) && arr(inn(MUSCLES))(e.secondary) && inn(TYPES)(e.type) &&
  (e.weightMeaning === null || e.weightMeaning === 'one' || e.weightMeaning === 'both') &&
  bool(e.perSide) && n(e.step) && str(e.hint) && bool(e.hidden)
const okWorkout = (w: unknown) => isObj(w) && id(w.id) && n(w.startedAt) && nn(w.finishedAt) && inn(PLACES)(w.place) &&
  inn(MODES)(w.mode) && n(w.minutes) &&
  str(w.note) && arr(id)(w.exerciseIds) && (w.currentExerciseId === null || id(w.currentExerciseId))
const okSet = (s: unknown) => isObj(s) && id(s.id) && id(s.workoutId) && id(s.exerciseId) && n(s.createdAt) &&
  nn(s.weight) && nn(s.reps) && nn(s.seconds) && (s.band === null || (typeof s.band === 'number' && s.band in BANDS))
const okSettings = (s: unknown) => isObj(s) && n(s.weeklyTarget) && arr(inn(MUSCLES))(s.targets) && n(s.restSeconds) && n(s.backupEveryDays) &&
  nn(s.lastBackupAt) && inn(PLACES)(s.place) && inn(MODES)(s.mode) && bool(s.soundInSilentMode) && isObj(s.equipment) &&
  Object.keys(PLACES).every((p) => arr(inn(EQUIPMENT))((s.equipment as Obj)[p]))

/** Проверяет файл целиком до того, как что-либо менять. Бросает понятную ошибку */
export function parseBackup(text: string): Backup {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error('Это не файл копии: его не удалось прочитать.') }
  if (!isObj(raw) || raw.app !== 'workout-tracker') throw new Error('Это файл не из трекера тренировок.')
  if (raw.version !== 1 && raw.version !== 2 && raw.version !== 3) throw new Error('Копия сделана в более новой версии. Сначала обновите приложение.')
  const settings = isObj(raw.settings) ? { ...DEFAULT_SETTINGS, ...raw.settings } : DEFAULT_SETTINGS
  const { exercises, sets } = raw
  // В первой версии копии не было способа записи и длительности
  const workouts = raw.version === 1 && Array.isArray(raw.workouts)
    ? raw.workouts.map((w) => (isObj(w) ? { mode: 'live', minutes: 0, ...w } : w)) : raw.workouts
  const bad = () => new Error('Файл копии повреждён. Данные на телефоне не изменены.')
  if (!arr(okExercise)(exercises) || !arr(okWorkout)(workouts) || !arr(okSet)(sets) || !okSettings(settings)) throw bad()
  const b = { ...raw, version: 3, workouts, settings } as unknown as Backup
  if (raw.version !== 3) b.exercises = b.exercises.map(upgradeMuscles)
  for (const list of [b.exercises, b.workouts, b.sets]) if (new Set(list.map((x) => x.id)).size !== list.length) throw bad()
  const ex = new Set(b.exercises.map((x) => x.id)), wo = new Set(b.workouts.map((x) => x.id))
  if (b.sets.some((s) => !ex.has(s.exerciseId) || !wo.has(s.workoutId))) throw bad()
  if (b.workouts.some((w) => w.exerciseIds.some((x) => !ex.has(x)) || (w.currentExerciseId && !ex.has(w.currentExerciseId)))) throw bad()
  if (b.workouts.filter((w) => w.finishedAt === null).length > 1) throw bad()
  return b
}

/** Заменяет все данные одной операцией: либо всё, либо ничего */
export async function restoreBackup(b: Backup) {
  await db.transaction('rw', db.exercises, db.workouts, db.sets, db.kv, async () => {
    await Promise.all([db.exercises.clear(), db.workouts.clear(), db.sets.clear(), db.kv.clear()])
    await db.exercises.bulkAdd(b.exercises)
    await db.workouts.bulkAdd(b.workouts)
    await db.sets.bulkAdd(b.sets)
    await db.kv.put({ key: 'settings', value: { ...b.settings, lastBackupAt: b.exportedAt } })
  })
  await seedMissing()
}

/** Меню «Поделиться», а где его нет, обычное скачивание. false, если пользователь закрыл меню */
async function shareFile(file: File): Promise<boolean> {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }) } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false
      throw e
    }
  } else {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  }
  return true
}
const fileDay = (t: number) => {
  const d = new Date(t)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-')
}

export async function shareBackup(): Promise<boolean> {
  const b = await makeBackup()
  if (!(await shareFile(new File([JSON.stringify(b)], `trenirovki-${fileDay(b.exportedAt)}.json`, { type: 'application/json' })))) return false
  await updateSettings({ lastBackupAt: b.exportedAt })
  return true
}

export async function shareCsv(): Promise<boolean> {
  const b = await makeBackup()
  return shareFile(new File([toCsv(b.workouts, b.sets, b.exercises)], `trenirovki-${fileDay(b.exportedAt)}.csv`, { type: 'text/csv' }))
}
