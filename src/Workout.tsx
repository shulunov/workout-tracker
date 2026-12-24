import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { shareBackup } from './backup'
import {
  DEFAULT_SETTINGS, addSet, changeWhen, db, deleteSet, deleteWorkout, finishWorkout, getActive, getRest, getSettings, openExercise, removeExercise, shiftRest,
  startWorkout, stopRest, updateSettings,
} from './db'
import { ExerciseEditor, ExerciseList } from './Exercises'
import { HistorySheet } from './History'
import { MODES, PLACES, keys } from './labels'
import { backupDue, clock, dayText, draftValues, formatSet, hasTime, plural, previousSets, restLeft, setProblem, setsWord, shouldBeep } from './logic'
import { SettingsSheet } from './Settings'
import { beep } from './sound'
import { recordIds } from './stats'
import type { Exercise, Mode, SetValues, Workout, WorkoutSet } from './types'
import { Chips, ConfirmButton, Sheet, Stepper, toast, useNow } from './ui'
import { ValuesInput } from './Values'

const HOUR = 3600_000
const pad = (n: number) => String(n).padStart(2, '0')
/** Значение для поля «дата и время» по часам телефона */
const toInput = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function WhenFields({ startedAt, minutes, onChange }: {
  startedAt: number; minutes: number; onChange: (startedAt: number, minutes: number) => void
}) {
  return (
    <>
      <label className="field">Начало тренировки
        <input type="datetime-local" value={toInput(startedAt)} max={toInput(Date.now())} onChange={(e) => {
          const t = new Date(e.target.value).getTime()
          if (Number.isFinite(t)) onChange(t, minutes)
        }} />
      </label>
      <Stepper label="Длительность, минут (0, если не помните)" value={minutes} step={5} integer onChange={(m) => onChange(startedAt, m)} />
    </>
  )
}
const inFuture = (t: number) => t > Date.now() && (toast('Начало тренировки ещё не наступило. Проверьте дату и время'), true)

function WhenSheet({ workout, onClose }: { workout: Workout; onClose: () => void }) {
  const [t, setT] = useState(workout.startedAt)
  const [m, setM] = useState(workout.finishedAt ? Math.round((workout.finishedAt - workout.startedAt) / 60_000) : workout.minutes)
  return (
    <Sheet title="Дата и время" onClose={onClose}>
      {workout.finishedAt === null && workout.mode === 'live' && <p>Запись продолжится без часов и таймера отдыха.</p>}
      <WhenFields startedAt={t} minutes={m} onChange={(a, b) => { setT(a); setM(b) }} />
      <button className="primary" onClick={async () => { if (inFuture(t)) return; await changeWhen(workout.id, t, m); onClose() }}>Сохранить</button>
    </Sheet>
  )
}

export function WorkoutScreen() {
  const active = useLiveQuery(getActive)
  if (active === undefined) return null
  if (!active) return <StartScreen />
  return active.currentExerciseId
    ? <LogScreen key={active.currentExerciseId} workout={active} exerciseId={active.currentExerciseId} />
    : <ActiveScreen workout={active} />
}

function StartScreen() {
  const settings = useLiveQuery(getSettings) ?? DEFAULT_SETTINGS
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [when, setWhen] = useState(() => ({ startedAt: Date.now() - HOUR, minutes: 60 }))
  const [opened, setOpened] = useState<string | null>(null)
  const last = useLiveQuery(async () => {
    const first = await db.workouts.orderBy('startedAt').first()
    const workout = await db.workouts.orderBy('startedAt').last()
    return { first, workout, sets: workout ? await db.sets.where('workoutId').equals(workout.id).sortBy('createdAt') : [] }
  })
  const due = last && backupDue(settings.lastBackupAt, last.first?.startedAt ?? null, settings.backupEveryDays, Date.now())
  return (
    <div className="page">
      <header className="top"><h1>Тренировка</h1>
        <button className="secondary small" onClick={() => setSettingsOpen(true)}>Настройки</button></header>
      {due && (
        <div className="card">
          <strong>Пора сохранить копию</strong>
          <p>Отправьте файл себе в Telegram или на почту, чтобы не потерять тренировки.</p>
          <button className="secondary" onClick={async () => { if (await shareBackup()) toast('Копия готова') }}>Сделать копию</button>
        </div>
      )}
      <div className="field">Где тренируетесь
        <Chips options={PLACES} order={keys(PLACES)} selected={[settings.place]} onToggle={(place) => updateSettings({ place })} />
      </div>
      <div className="field">Когда записываю тренировку
        <Chips options={MODES} order={keys(MODES)} selected={[settings.mode]} onToggle={(mode: Mode) => updateSettings({ mode })} />
      </div>
      {settings.mode === 'after' && <WhenFields {...when} onChange={(startedAt, minutes) => setWhen({ startedAt, minutes })} />}
      <button className="primary huge" onClick={async () => {
        const after = settings.mode === 'after'
        if (after && inFuture(when.startedAt)) return
        void navigator.storage?.persist?.().catch(() => false)
        await startWorkout(settings.place, after ? { mode: 'after', ...when } : undefined)
      }}>{settings.mode === 'after' ? 'Внести тренировку' : 'Начать тренировку'}</button>
      {last?.workout?.finishedAt && (
        <div className="card">
          <strong>Прошлая тренировка</strong>
          <p>{dayText(last.workout.startedAt)}, {PLACES[last.workout.place].toLowerCase()}{minutesText(last.workout)}</p>
          <Summary workout={last.workout} sets={last.sets} />
          {last.workout.note && <p>{last.workout.note}</p>}
          <button className="secondary" onClick={() => setOpened(last.workout!.id)}>Изменить тренировку</button>
        </div>
      )}
      {opened && <WorkoutSheet id={opened} onClose={() => setOpened(null)} />}
      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}
    </div>
  )
}

function Summary({ workout, sets }: { workout: Workout; sets: WorkoutSet[] }) {
  const list = useLiveQuery(() => db.exercises.bulkGet(workout.exerciseIds), [workout.exerciseIds.join()])
  return <>{list?.map((e) => e && (
    <p key={e.id}><b>{e.name}</b><br />{sets.filter((s) => s.exerciseId === e.id).map((s) => formatSet(s, e)).join(', ')}</p>
  ))}</>
}

/** Длительность для списков, если она известна */
export const minutesText = (w: Workout) => {
  const m = Math.round(((w.finishedAt ?? w.startedAt) - w.startedAt) / 60_000)
  return m >= 1 ? `, ${m} мин` : ''
}

/** Законченная тренировка: можно исправить подходы, упражнения, дату и заметку */
export function WorkoutSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const data = useLiveQuery(async () => {
    const workout = await db.workouts.get(id)
    if (!workout) return null
    const exercises = (await db.exercises.bulkGet(workout.exerciseIds)).filter((e) => e !== undefined)
    const all = await db.sets.where('exerciseId').anyOf(workout.exerciseIds).sortBy('createdAt')
    const records = new Set(exercises.flatMap((e) => [...recordIds(e, all.filter((s) => s.exerciseId === e.id))]))
    return { workout, exercises, records, sets: all.filter((s) => s.workoutId === id) }
  }, [id])
  const [set, setSet] = useState<WorkoutSet | null>(null)
  const [exercise, setExercise] = useState<Exercise | null>(null)
  const [changing, setChanging] = useState(false)
  // Удалили последний подход: тренировки больше нет
  useEffect(() => { if (data === null) onClose() }, [data, onClose])
  if (!data) return null
  const { workout, exercises, records, sets } = data
  const setOwner = exercises.find((e) => e.id === set?.exerciseId)
  return (
    <Sheet title={dayText(workout.startedAt)} onClose={onClose}>
      <p className="muted">{PLACES[workout.place]}{minutesText(workout)}, {setsWord(sets.length)}</p>
      {exercises.map((e) => (
        <section key={e.id}>
          <div className="top"><h3>{e.name}</h3>
            <button className="secondary small" aria-label={`Изменить упражнение ${e.name}`} onClick={() => setExercise(e)}>Изменить</button></div>
          {sets.filter((s) => s.exerciseId === e.id).map((s, i) => (
            <SetButton key={s.id} n={i + 1} text={formatSet(s, e)} record={records.has(s.id)} onClick={() => setSet(s)} />
          ))}
        </section>
      ))}
      <label className="field">Заметка
        <textarea rows={2} defaultValue={workout.note} onBlur={(e) => db.workouts.update(id, { note: e.target.value.trim() })} />
      </label>
      <button className="secondary" onClick={() => setChanging(true)}>Дата и время</button>
      <ConfirmButton label="Удалить тренировку" confirm={`Нажмите ещё раз: удалится ${setsWord(sets.length)}`} onConfirm={async () => { await deleteWorkout(id); toast('Тренировка удалена') }} />
      {set && setOwner && <SetEditor exercise={setOwner} set={set} onClose={() => setSet(null)} />}
      {exercise && <ExerciseEditor exercise={exercise} isNew={false} onClose={() => setExercise(null)} onSaved={() => setExercise(null)} />}
      {changing && <WhenSheet workout={workout} onClose={() => setChanging(false)} />}
    </Sheet>
  )
}

function SetButton({ n, text, record, onClick }: { n: number; text: string; record: boolean; onClick: () => void }) {
  return (
    <button className="card set" onClick={onClick}>
      <span>{n}</span><strong>{text}</strong>{record && <em className="badge">Рекорд</em>}<small>Изменить</small>
    </button>
  )
}

function Elapsed({ from }: { from: number }) {
  return <>{clock((useNow(1000) - from) / 1000)}</>
}

function ActiveScreen({ workout }: { workout: Workout }) {
  const [picking, setPicking] = useState(false)
  const [changing, setChanging] = useState(false)
  const after = workout.mode === 'after'
  const [finishing, setFinishing] = useState(false)
  const [note, setNote] = useState('')
  const sets = useLiveQuery(() => db.sets.where('workoutId').equals(workout.id).sortBy('createdAt'), [workout.id])
  const exercises = useLiveQuery(() => db.exercises.bulkGet(workout.exerciseIds), [workout.exerciseIds.join()])
  if (!sets || !exercises) return null
  return (
    <div className="page">
      <header className="top">
        <div><h1>{after ? 'Запись тренировки' : 'Идёт тренировка'}</h1>
          <p className="muted">{PLACES[workout.place]} · {after ? dayText(workout.startedAt) : <Elapsed from={workout.startedAt} />}</p></div>
        <button className="secondary small" onClick={() => setFinishing(true)}>Закончить</button>
      </header>
      {!exercises.length && <p className="empty">Выберите первое упражнение.</p>}
      <ul className="list">
        {exercises.map((e) => {
          if (!e) return null
          const mine = sets.filter((s) => s.exerciseId === e.id)
          return (
            <li key={e.id}><button className="card row" onClick={() => openExercise(workout.id, e.id)}>
              <strong>{e.name}</strong>
              <small>{mine.length ? `${setsWord(mine.length)}: ${mine.map((s) => formatSet(s, e)).join(', ')}` : 'Подходов пока нет'}</small>
            </button></li>
          )
        })}
      </ul>
      <button className="primary huge" onClick={() => setPicking(true)}>Выбрать упражнение</button>
      <button className="link" onClick={() => setChanging(true)}>{after ? 'Изменить дату и время' : 'Я уже потренировался, записываю после'}</button>
      {changing && <WhenSheet workout={workout} onClose={() => setChanging(false)} />}
      {picking && (
        <Sheet title="Выберите упражнение" onClose={() => setPicking(false)}>
          <ExerciseList place={workout.place} onPick={(e) => openExercise(workout.id, e.id)} />
        </Sheet>
      )}
      {finishing && (
        <Sheet title="Закончить тренировку?" onClose={() => setFinishing(false)}>
          {sets.length ? (
            <>
              <p>{setsWord(sets.length)}, {plural(new Set(sets.map((s) => s.exerciseId)).size, 'упражнение', 'упражнения', 'упражнений')}.</p>
              <label className="field">Заметка, если нужна
                <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
              </label>
            </>
          ) : <p>Подходов нет, поэтому тренировка не сохранится.</p>}
          <button className="primary" onClick={async () => { await finishWorkout(workout.id, note); if (sets.length) toast(`Тренировка за ${dayText(workout.startedAt)} сохранена`) }}>{sets.length ? 'Закончить и сохранить' : 'Закончить без сохранения'}</button>
        </Sheet>
      )}
    </div>
  )
}

function LogScreen({ workout, exerciseId }: { workout: Workout; exerciseId: string }) {
  const data = useLiveQuery(async () => {
    const [exercise, sets] = await Promise.all([
      db.exercises.get(exerciseId), db.sets.where('exerciseId').equals(exerciseId).sortBy('createdAt'),
    ])
    return { exercise, today: sets.filter((s) => s.workoutId === workout.id), previous: previousSets(sets, workout), records: exercise ? recordIds(exercise, sets) : new Set<string>() }
  }, [exerciseId, workout.id, workout.startedAt])
  if (!data) return null
  return (
    <div className="page">
      <header className="top">
        <button className="secondary small" onClick={() => openExercise(workout.id, null)}>‹ К списку</button>
        <span className="muted">{workout.mode === 'after' ? dayText(workout.startedAt) : <Elapsed from={workout.startedAt} />}</span>
      </header>
      {data.exercise ? <LogForm key={`${data.exercise.type}${data.exercise.perSide}`} workout={workout} exercise={data.exercise} today={data.today} previous={data.previous} records={data.records} />
        : <p className="empty">Упражнение не найдено.</p>}
    </div>
  )
}

function LogForm({ workout, exercise: e, today, previous, records }: {
  workout: Workout; exercise: Exercise; today: WorkoutSet[]; previous: WorkoutSet[]; records: Set<string>
}) {
  const [draft, setDraft] = useState<SetValues>(() => draftValues(e, today, previous))
  const [editing, setEditing] = useState<WorkoutSet | null>(null)
  const [editor, setEditor] = useState(false)
  const [history, setHistory] = useState(false)
  const [locked, setLocked] = useState(false)
  const busy = useRef(false)
  const problem = setProblem(e, draft)
  const save = async () => {
    if (busy.current) return // защита от двойного нажатия
    busy.current = true
    setLocked(true)
    try {
      const id = await addSet(workout.id, e.id, draft)
      if (recordIds(e, await db.sets.where('exerciseId').equals(e.id).toArray()).has(id)) toast(`Новый рекорд: ${formatSet(draft, e)}!`)
    } finally {
      setTimeout(() => { busy.current = false; setLocked(false) }, 700)
    }
  }
  return (
    <>
      <h1>{e.name}</h1>
      {e.hint && <p className="muted">{e.hint}</p>}
      <div className="card">
        <span className="label">Прошлый раз{previous[0] && `, ${dayText(previous[0].createdAt)}`}</span>
        <strong className="past">{previous.length ? previous.map((s) => formatSet(s, e)).join(', ') : 'Ещё не делали'}</strong>
      </div>
      <ValuesInput exercise={e} value={draft} onChange={setDraft} />
      {hasTime(e.type) && workout.mode === 'live' && <Stopwatch onStop={(seconds) => setDraft({ ...draft, seconds })} />}
      <button className="primary huge" disabled={!!problem || locked} onClick={save}>{problem ?? `Записать подход ${today.length + (locked ? 0 : 1)}`}</button>
      {workout.mode === 'live' && <RestPicker />}
      {today.length > 0 && (
        <section>
          <h2>{workout.mode === 'after' ? 'Подходы' : 'Сегодня'}</h2>
          <ol className="list">
            {today.map((s, i) => (
              <li key={s.id}><SetButton n={i + 1} text={formatSet(s, e)} record={records.has(s.id)} onClick={() => setEditing(s)} /></li>
            ))}
          </ol>
        </section>
      )}
      <button className="link" onClick={() => setHistory(true)}>История и рекорды</button>
      {history && <HistorySheet exerciseId={e.id} onClose={() => setHistory(false)} />}
      <button className="link" onClick={() => setEditor(true)}>Изменить упражнение (тип записи, мышцы, название)</button>
      {editor && <ExerciseEditor exercise={e} isNew={false} onClose={() => setEditor(false)} onSaved={() => setEditor(false)} />}
      {!today.length && <button className="link" onClick={() => removeExercise(workout.id, e.id)}>Убрать упражнение из тренировки</button>}
      {editing && <SetEditor exercise={e} set={editing} onClose={() => setEditing(null)} />}
    </>
  )
}

export function SetEditor({ exercise, set, onClose }: { exercise: Exercise; set: WorkoutSet; onClose: () => void }) {
  const [v, setV] = useState<SetValues>({ weight: set.weight, reps: set.reps, band: set.band, seconds: set.seconds })
  const problem = setProblem(exercise, v)
  return (
    <Sheet title="Исправить подход" onClose={onClose}>
      <ValuesInput exercise={exercise} value={v} onChange={setV} />
      <button className="primary" disabled={!!problem} onClick={async () => { await db.sets.update(set.id, v); onClose() }}>{problem ?? 'Сохранить'}</button>
      <ConfirmButton label="Удалить подход" confirm="Нажмите ещё раз, чтобы удалить" onConfirm={async () => { await deleteSet(set.id); onClose() }} />
    </Sheet>
  )
}

function Stopwatch({ onStop }: { onStop: (seconds: number) => void }) {
  const [from, setFrom] = useState<number | null>(null)
  if (from === null) return <button className="secondary" onClick={() => setFrom(Date.now())}>Запустить секундомер</button>
  return <button className="secondary" onClick={() => { onStop(Math.max(1, Math.round((Date.now() - from) / 1000))); setFrom(null) }}>
    Стоп · <Elapsed from={from} /></button>
}

const REST: Record<number, string> = { 60: '60 сек', 90: '90 сек', 120: '120 сек', 0: 'Своё' }
function RestPicker() {
  const settings = useLiveQuery(getSettings)
  const [open, setOpen] = useState(false)
  if (!settings) return null
  const s = settings.restSeconds
  const custom = ![60, 90, 120].includes(s)
  return (
    <div className="field">Отдых после подхода
      <Chips options={{ ...REST, 0: custom ? `Своё: ${s} сек` : 'Своё' }} order={[60, 90, 120, 0]} selected={[custom ? 0 : s]}
        onToggle={(k) => (k ? updateSettings({ restSeconds: k }) : setOpen(true))} />
      {open && (
        <Sheet title="Своё время отдыха" onClose={() => setOpen(false)}>
          <Stepper label="Отдых, секунд" value={s} step={15} min={5} integer onChange={(restSeconds) => updateSettings({ restSeconds })} />
          <button className="primary" onClick={() => setOpen(false)}>Готово</button>
        </Sheet>
      )}
    </div>
  )
}

/** Видна на всех экранах, пока идёт отдых */
export function RestBar() {
  const rest = useLiveQuery(getRest)
  const silent = useLiveQuery(getSettings)?.soundInSilentMode ?? false
  const now = useNow(250)
  const prev = useRef(now)
  useEffect(() => {
    if (rest && shouldBeep(rest, prev.current, now)) void beep(silent)
    prev.current = now
  }, [now, rest, silent])
  if (!rest || now - rest.endsAt > 10 * 60_000) return null
  const left = Math.min(restLeft(rest, now), rest.duration)
  if (!left) return (
    <button className="rest over" onClick={() => stopRest()}><strong>Отдых окончен</strong><span>Нажмите, чтобы убрать</span></button>
  )
  return (
    <div className="rest" role="timer" aria-label="Отдых">
      <button onClick={() => shiftRest(-15)} aria-label="Меньше на 15 секунд">−15</button>
      <strong>{clock(left)}</strong>
      <button onClick={() => shiftRest(15)} aria-label="Больше на 15 секунд">+15</button>
      <button onClick={() => stopRest()}>Стоп</button>
    </div>
  )
}
