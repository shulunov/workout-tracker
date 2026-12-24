export type Place = 'home' | 'outdoor' | 'gym'
export type Equipment =
  | 'none' | 'dumbbell' | 'kettlebell' | 'band' | 'pullup' | 'dips' | 'bench' | 'barbell' | 'machine'
export type Muscle =
  | 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'abs' | 'lowback'
  | 'glutes' | 'quads' | 'hams' | 'calves' | 'traps' | 'rearDelts' | 'forearms' | 'obliques' | 'adductors'
  | 'rhomboids' | 'rotatorCuff' | 'serratus' | 'neck' | 'deepCore' | 'hipFlexors' | 'abductors' | 'shins'
/** weight: вес + повторения; bodyweight: свой вес (+ отягощение); band: резинка; time: время; weighttime: вес + время */
export type RecordType = 'weight' | 'bodyweight' | 'band' | 'time' | 'weighttime'
/** Что означает записанный вес гантелей: одной или двух вместе */
export type WeightMeaning = 'one' | 'both' | null

export interface Exercise {
  id: string
  name: string
  equipment: Equipment[]
  places: Place[]
  primary: Muscle[]
  secondary: Muscle[]
  type: RecordType
  weightMeaning: WeightMeaning
  perSide: boolean
  /** шаг кнопок + и - для веса, кг */
  step: number
  hint: string
  hidden: boolean
}

/** live: записываю во время тренировки; after: заполняю позже, без таймера и часов */
export type Mode = 'live' | 'after'

export interface Workout {
  id: string
  startedAt: number
  /** null, пока тренировка не закончена */
  finishedAt: number | null
  mode: Mode
  /** длительность, указанная вручную для mode = after; 0: не указана */
  minutes: number
  place: Place
  note: string
  exerciseIds: string[]
  currentExerciseId: string | null
}

export interface SetValues {
  weight: number | null
  reps: number | null
  band: number | null
  seconds: number | null
}

export interface WorkoutSet extends SetValues {
  id: string
  workoutId: string
  exerciseId: string
  createdAt: number
}

export interface Settings {
  weeklyTarget: number
  /** мышцы, для которых проверяется норма */
  targets: Muscle[]
  restSeconds: number
  backupEveryDays: number
  lastBackupAt: number | null
  mode: Mode
  place: Place
  equipment: Record<Place, Equipment[]>
  soundInSilentMode: boolean
}

export interface Rest {
  endsAt: number
  duration: number
}
