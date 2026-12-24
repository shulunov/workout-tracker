import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, getSettings, updateSettings } from './db'
import { HistorySheet } from './History'
import { EQUIPMENT, MUSCLES, MUSCLE_SECTIONS, PLACES, keys } from './labels'
import { dayText, formatSet, num, setsWord } from './logic'
import { LONG_DAYS, balance, bests, daysBetween, lagging, suggest, type MuscleRow, type Status } from './stats'
import type { Exercise, Muscle, Settings, WorkoutSet } from './types'
import { Chips, Sheet, Stepper, toggle } from './ui'

const VIEWS = { balance: 'Баланс мышц', exercises: 'Упражнения' }
const STATUS: Record<Status, string> = { ok: '✓ Норма', low: '↓ Мало', long: '! Давно не было' }

const agoText = (last: number | null, now: number) => {
  if (last === null) return 'ещё не тренировали'
  const d = daysBetween(last, now)
  return d <= 0 ? 'сегодня' : d === 1 ? 'вчера' : `${d} дн. назад`
}

export function ProgressScreen() {
  const [view, setView] = useState<keyof typeof VIEWS>('balance')
  const [history, setHistory] = useState<string | null>(null)
  const data = useLiveQuery(async () => ({ sets: await db.sets.toArray(), exercises: await db.exercises.toArray(), settings: await getSettings() }))
  if (!data) return null
  return (
    <div className="page">
      <h1>Прогресс</h1>
      <Chips options={VIEWS} order={keys(VIEWS)} selected={[view]} onToggle={setView} />
      {view === 'balance' ? <BalanceView {...data} onExercise={setHistory} /> : <ExercisesView {...data} onExercise={setHistory} />}
      {history && <HistorySheet exerciseId={history} onClose={() => setHistory(null)} />}
    </div>
  )
}

interface Data { sets: WorkoutSet[]; exercises: Exercise[]; onExercise: (id: string) => void }

function ExercisesView({ sets, exercises, onExercise }: Data) {
  const by = new Map<string, WorkoutSet[]>()
  for (const s of sets) by.set(s.exerciseId, [...(by.get(s.exerciseId) ?? []), s])
  const last = (id: string) => Math.max(...by.get(id)!.map((s) => s.createdAt))
  const list = exercises.filter((e) => by.has(e.id)).sort((a, b) => last(b.id) - last(a.id))
  if (!list.length) return <p className="empty">Здесь появятся упражнения, которые вы записали.</p>
  return (
    <ul className="list">{list.map((e) => (
      <li key={e.id}><button className="card row" onClick={() => onExercise(e.id)}>
        <strong>{e.name}</strong>
        <small>Лучший результат: {formatSet(bests(e, by.get(e.id)!)[0].set, e)}</small>
        <small>Последний раз: {dayText(last(e.id))}</small>
      </button></li>
    ))}</ul>
  )
}

function Suggestions({ muscle, exercises, sets, settings, onExercise }: Data & { muscle: Muscle; settings: Settings }) {
  const list = suggest(muscle, exercises, settings.place, settings.equipment[settings.place], sets)
  if (!list.length) return <p className="muted">Для этого места и инвентаря упражнений нет. Выберите другое место или добавьте своё упражнение.</p>
  return <>{list.map((e) => (
    <button key={e.id} className="card row" onClick={() => onExercise(e.id)}>
      <strong>{e.name}</strong>
      <small>{e.equipment.map((q) => EQUIPMENT[q]).join(' · ')}{!e.primary.includes(muscle) && ' · мышца вспомогательная'}</small>
    </button>
  ))}</>
}

function BalanceView({ sets, exercises, settings, onExercise }: Data & { settings: Settings }) {
  const [opened, setOpened] = useState<Muscle | null>(null)
  const [norm, setNorm] = useState(false)
  const now = Date.now()
  const target = settings.weeklyTarget
  const b = balance(sets, exercises, target, now)
  const weak = lagging(b, settings.targets)
  const common = { sets, exercises, settings, onExercise }
  if (b.readyAt === null) return <p className="empty">Баланс появится после первой тренировки.</p>
  return (
    <>
      {!b.ready && <div className="card"><strong>Пока только цифры</strong>
        <p>Оценка и советы появятся {dayText(b.readyAt)}: для выводов нужны две недели записей.</p></div>}
      {b.ready && !weak.length && <div className="card"><strong>Всё в норме</strong><p>Каждая группа с нормой получила за 7 дней не меньше {target} подх.</p></div>}
      {weak.length > 0 && (
        <section>
          <h2>Чего не хватает</h2>
          <Chips options={PLACES} order={keys(PLACES)} selected={[settings.place]} onToggle={(place) => updateSettings({ place })} />
          {weak.slice(0, 3).map((m) => (
            <section key={m}><h3>{MUSCLES[m]}: {num(b.rows[m].week)} из {target}, {agoText(b.rows[m].last, now)}</h3><Suggestions muscle={m} {...common} /></section>
          ))}
        </section>
      )}
      <section>
        <h2>Подходы за 7 дней</h2>
        <button className="secondary" onClick={() => setNorm(true)}>Норма: {setsWord(target)} в неделю</button>
      </section>
      {MUSCLE_SECTIONS.map(([title, list]) => (
        <section key={title}><h3>{title}</h3>
          <ul className="list">{list.map((m) => (
            <li key={m}><MuscleButton muscle={m} row={b.rows[m]} target={settings.targets.includes(m) ? target : null} ready={b.ready} onClick={() => setOpened(m)} /></li>
          ))}</ul>
        </section>
      ))}
      <p className="muted">Подход даёт 1 основной мышце и 0,5 вспомогательной. Вес и тяжесть подхода не учитываются. «Давно» значит {LONG_DAYS} дней и больше.</p>
      {norm && (
        <Sheet title="Норма" onClose={() => setNorm(false)}>
          <Stepper label="Подходов в неделю на группу мышц" value={target} step={1} min={1} integer onChange={(weeklyTarget) => updateSettings({ weeklyTarget })} />
          <p className="muted">Для каких мышц проверять норму. Остальные просто считаются.</p>
          {MUSCLE_SECTIONS.map(([title, list]) => (
            <div key={title} className="muscles"><b>{title}</b>
              <Chips options={MUSCLES} order={list} selected={settings.targets} onToggle={(m) => updateSettings({ targets: toggle(settings.targets, m) })} /></div>
          ))}
          <button className="primary" onClick={() => setNorm(false)}>Готово</button>
        </Sheet>
      )}
      {opened && (
        <Sheet title={MUSCLES[opened]} onClose={() => setOpened(null)}>
          <p>За 7 дней: <b>{num(b.rows[opened].week)}</b>{settings.targets.includes(opened) && ` из ${target}`}<br />
            За 28 дней: <b>{num(b.rows[opened].month)}</b>{settings.targets.includes(opened) && ` из ${target * 4}`}<br />
            Последний раз: {agoText(b.rows[opened].last, now)}</p>
          <label className="check"><input type="checkbox" checked={settings.targets.includes(opened)}
            onChange={() => updateSettings({ targets: toggle(settings.targets, opened) })} />Проверять норму для этой группы</label>
          <h3>Чем тренировать</h3>
          <Chips options={PLACES} order={keys(PLACES)} selected={[settings.place]} onToggle={(place) => updateSettings({ place })} />
          <Suggestions muscle={opened} {...common} />
        </Sheet>
      )}
    </>
  )
}

function MuscleButton({ muscle, row, target, ready, onClick }: {
  muscle: Muscle; row: MuscleRow; target: number | null; ready: boolean; onClick: () => void
}) {
  return (
    <button className="card muscle" onClick={onClick}>
      <span className="muscle-top"><strong>{MUSCLES[muscle]}</strong><b>{num(row.week)}{target !== null && <small> из {target}</small>}</b></span>
      {target !== null && <span className="meter"><i style={{ width: `${Math.min(100, (row.week / target) * 100)}%` }} /></span>}
      <span className="muscle-top"><small>За 28 дней: {num(row.month)}</small>
        {ready && target !== null && <small className={`status ${row.status}`}>{STATUS[row.status]}</small>}</span>
    </button>
  )
}
