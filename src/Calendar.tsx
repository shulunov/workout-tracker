import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from './db'
import { PLACES } from './labels'
import { dayText, plural, setsWord } from './logic'
import { dayKey, monthGrid } from './stats'
import type { Workout } from './types'
import { minutesText, WorkoutSheet } from './Workout'

const WEEK = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']

export function CalendarScreen() {
  const today = new Date()
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [opened, setOpened] = useState<string | null>(null)
  const [day, setDay] = useState<number | null>(null)
  const workouts = useLiveQuery(async () => {
    const list = (await db.workouts.orderBy('startedAt').toArray()).filter((w) => w.finishedAt !== null)
    return Promise.all(list.map(async (w) => ({ w, sets: await db.sets.where('workoutId').equals(w.id).count() })))
  })
  if (!workouts) return null
  const days = new Map<number, Workout[]>()
  for (const { w } of workouts) days.set(dayKey(w.startedAt), [...(days.get(dayKey(w.startedAt)) ?? []), w])
  const shift = (n: number) => { setDay(null); setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1)) }
  const inMonth = workouts.filter(({ w }) => {
    const d = new Date(w.startedAt)
    return d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth() && (day === null || dayKey(w.startedAt) === day)
  }).reverse()
  const title = month.toLocaleDateString('ru-RU', { month: 'long' })
  return (
    <div className="page">
      <h1>Календарь</h1>
      <div className="month">
        <button className="secondary icon" aria-label="Предыдущий месяц" onClick={() => shift(-1)}>‹</button>
        <h2>{title[0].toUpperCase() + title.slice(1)} {month.getFullYear()}</h2>
        <button className="secondary icon" aria-label="Следующий месяц" onClick={() => shift(1)}
          disabled={month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth()}>›</button>
      </div>
      <div className="calendar">
        {WEEK.map((w) => <span key={w} className="weekday">{w}</span>)}
        {monthGrid(month.getFullYear(), month.getMonth()).map((t, i) => {
          if (t === null) return <span key={i} />
          const list = days.get(t)
          const n = new Date(t).getDate()
          const cls = t === dayKey(today.getTime()) ? 'day today' : 'day'
          if (!list) return <span key={i} className={cls}>{n}</span>
          return <button key={i} className={`${cls} done`} aria-label={`${dayText(t)}: ${plural(list.length, 'тренировка', 'тренировки', 'тренировок')}`}
            onClick={() => (list.length === 1 ? setOpened(list[0].id) : setDay(t))}>{n}</button>
        })}
      </div>
      <h3>{day !== null ? dayText(day) : inMonth.length ? plural(inMonth.length, 'тренировка', 'тренировки', 'тренировок') : 'Тренировок в этом месяце нет'}</h3>
      {day !== null && <button className="link" onClick={() => setDay(null)}>Показать весь месяц</button>}
      <ul className="list">{inMonth.map(({ w, sets }) => (
        <li key={w.id}><button className="card row" onClick={() => setOpened(w.id)}>
          <strong>{dayText(w.startedAt)}</strong>
          <small>{PLACES[w.place]}{minutesText(w)}, {setsWord(sets)}, {plural(w.exerciseIds.length, 'упражнение', 'упражнения', 'упражнений')}</small>
        </button></li>
      ))}</ul>
      {opened && <WorkoutSheet id={opened} onClose={() => setOpened(null)} />}
    </div>
  )
}
