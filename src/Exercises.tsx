import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { DEFAULT_SETTINGS, db, deleteExercise, getSettings, isCustom, saveExercise, uid } from './db'
import { EQUIPMENT, MUSCLES, MUSCLE_SECTIONS, PLACES, TYPES, keys } from './labels'
import { filterExercises, hasWeight, setsWord, type Filter } from './logic'
import type { Exercise, Muscle, Place, RecordType, WeightMeaning } from './types'
import { Chips, ConfirmButton, Sheet, Stepper, toast, toggle } from './ui'

/** Список с фильтрами. С place и onPick работает как выбор упражнения для тренировки */
export function ExerciseList({ place, onPick }: { place?: Place; onPick?: (e: Exercise) => void }) {
  const all = useLiveQuery(() => db.exercises.toArray())
  const settings = useLiveQuery(getSettings) ?? DEFAULT_SETTINGS
  const [f, setF] = useState<Filter>({
    text: '', place: place ?? '', equipment: onPick ? 'mine' : '', muscle: '', showHidden: false,
  })
  const [editing, setEditing] = useState<Exercise | null>(null)
  if (!all) return null
  const list = filterExercises(all, f, settings.equipment[f.place || settings.place])
  const blank = (): Exercise => ({
    id: `my-${uid()}`, name: '', equipment: ['none'], places: [f.place || 'home'], primary: [], secondary: [],
    type: 'weight', weightMeaning: null, perSide: false, step: 1, hint: '', hidden: false,
  })
  return (
    <>
      <input className="search" type="search" placeholder="Найти упражнение" aria-label="Найти упражнение"
        value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} />
      <div className="filters">
        <select aria-label="Место" value={f.place} onChange={(e) => setF({ ...f, place: e.target.value as Filter['place'] })}>
          <option value="">Любое место</option>
          {keys(PLACES).map((k) => <option key={k} value={k}>{PLACES[k]}</option>)}
        </select>
        <select aria-label="Инвентарь" value={f.equipment} onChange={(e) => setF({ ...f, equipment: e.target.value as Filter['equipment'] })}>
          <option value="">Любой инвентарь</option>
          <option value="mine">Что у меня есть</option>
          {keys(EQUIPMENT).map((k) => <option key={k} value={k}>{EQUIPMENT[k]}</option>)}
        </select>
        <select aria-label="Мышцы" value={f.muscle} onChange={(e) => setF({ ...f, muscle: e.target.value as Filter['muscle'] })}>
          <option value="">Все мышцы</option>
          {MUSCLE_SECTIONS.map(([title, list]) => (
            <optgroup key={title} label={title}>{list.map((k) => <option key={k} value={k}>{MUSCLES[k]}</option>)}</optgroup>
          ))}
        </select>
      </div>
      <button className="secondary" onClick={() => setEditing(blank())}>+ Своё упражнение</button>
      {!list.length && <p className="empty">Ничего не нашлось. Измените фильтры или добавьте своё упражнение.</p>}
      <ul className="list">
        {list.map((e) => (
          <li key={e.id}>
            <button className={e.hidden ? 'card row faded' : 'card row'} onClick={() => (onPick ? onPick(e) : setEditing(e))}>
              <strong>{e.name}{e.hidden && ' (скрыто)'}</strong>
              <small>{[...e.primary.map((m) => MUSCLES[m]), ...e.equipment.map((q) => EQUIPMENT[q])].join(' · ')}</small>
            </button>
          </li>
        ))}
      </ul>
      {!onPick && all.some((e) => e.hidden) && (
        <button className="link" onClick={() => setF({ ...f, showHidden: !f.showHidden })}>
          {f.showHidden ? 'Не показывать скрытые' : 'Показать скрытые'}
        </button>
      )}
      {editing && (
        <ExerciseEditor exercise={editing} isNew={!all.some((e) => e.id === editing.id)} onClose={() => setEditing(null)}
          onSaved={(e, isNew) => { setEditing(null); if (isNew && onPick) onPick(e) }} />
      )}
    </>
  )
}

function MuscleChips(p: { selected: Muscle[]; onToggle: (m: Muscle) => void }) {
  return <>{MUSCLE_SECTIONS.map(([title, list]) => (
    <div key={title} className="muscles"><b>{title}</b><Chips options={MUSCLES} order={list} {...p} /></div>
  ))}</>
}

export function ExerciseEditor({ exercise, isNew, onClose, onSaved }: {
  exercise: Exercise; isNew: boolean; onClose: () => void; onSaved: (e: Exercise, isNew: boolean) => void
}) {
  const [e, setE] = useState(exercise)
  const used = useLiveQuery(() => db.sets.where('exerciseId').equals(exercise.id).count(), [exercise.id]) ?? 0
  // При записанных подходах тип можно поменять, только добавив вес: остальные замены испортили бы историю
  const upgrade = ({ bodyweight: 'weight', time: 'weighttime' } as Partial<Record<RecordType, RecordType>>)[exercise.type]
  const types = keys(TYPES).filter((k) => !used || k === exercise.type || k === upgrade)
  const converting = used > 0 && e.type !== exercise.type
  const [oldWeight, setOldWeight] = useState(0)
  const patch = (p: Partial<Exercise>) => setE({ ...e, ...p })
  const save = async (hidden = e.hidden) => {
    if (!e.name.trim()) return toast('Напишите название')
    if (!e.equipment.length) return toast('Выберите инвентарь')
    if (!e.places.length) return toast('Выберите место')
    if (!e.primary.length) return toast('Выберите хотя бы одну основную мышцу')
    if (converting && !(oldWeight > 0)) return toast('Укажите вес для старых подходов')
    const saved: Exercise = {
      ...e, name: e.name.trim(), hint: e.hint.trim(), hidden, step: e.step || 1,
      weightMeaning: hasWeight(e.type) && e.equipment.includes('dumbbell') ? e.weightMeaning ?? 'one' : null,
    }
    await saveExercise(saved, converting ? oldWeight : null)
    onSaved(saved, isNew)
  }
  return (
    <Sheet title={isNew ? 'Новое упражнение' : 'Упражнение'} onClose={onClose}>
      <label className="field">Название
        <input value={e.name} onChange={(x) => patch({ name: x.target.value })} />
      </label>
      <label className="field">Что записывать
        <select value={e.type} disabled={types.length < 2} onChange={(x) => patch({ type: x.target.value as RecordType })}>
          {types.map((k) => <option key={k} value={k}>{TYPES[k]}</option>)}
        </select>
        {used > 0 && !converting && <small>{types.length < 2 ? 'Нельзя изменить: по упражнению уже есть записи.' : 'По упражнению есть записи, поэтому к ним можно только добавить вес.'}</small>}
      </label>
      {converting && <Stepper label={`Вес для старых записей (${setsWord(used)}), кг`} value={oldWeight} step={1} onChange={setOldWeight} />}
      <div className="field">Инвентарь
        <Chips options={EQUIPMENT} order={keys(EQUIPMENT)} selected={e.equipment} onToggle={(k) => {
          const next = toggle(e.equipment, k)
          patch({ equipment: k === 'none' ? ['none'] : next.filter((q) => q !== 'none') })
        }} />
      </div>
      {hasWeight(e.type) && e.equipment.includes('dumbbell') && (
        <label className="field">Какой вес записывать
          <select value={e.weightMeaning ?? 'one'} onChange={(x) => patch({ weightMeaning: x.target.value as WeightMeaning })}>
            <option value="one">Вес одной гантели</option>
            <option value="both">Вес двух гантелей вместе</option>
          </select>
        </label>
      )}
      <div className="field">Где можно делать
        <Chips options={PLACES} order={keys(PLACES)} selected={e.places} onToggle={(k) => patch({ places: toggle(e.places, k) })} />
      </div>
      <div className="field">Основные мышцы
        <MuscleChips selected={e.primary}
          onToggle={(k) => patch({ primary: toggle(e.primary, k), secondary: e.secondary.filter((m) => m !== k) })} />
      </div>
      <div className="field">Вспомогательные мышцы
        <MuscleChips selected={e.secondary}
          onToggle={(k) => patch({ secondary: toggle(e.secondary, k), primary: e.primary.filter((m) => m !== k) })} />
      </div>
      <label className="check"><input type="checkbox" checked={e.perSide} onChange={(x) => patch({ perSide: x.target.checked })} />
        Делаю в обе стороны по очереди (одно число на каждую сторону)</label>
      {used > 0 && e.perSide !== exercise.perSide && <p className="muted">Числа в старых записях не изменятся, но читаться будут {e.perSide ? 'как «на каждую»' : 'как общие'}.</p>}
      {(hasWeight(e.type) || e.type === 'bodyweight') && (
        <Stepper label="На сколько кг меняют вес кнопки + и −. Сам вес укажете при записи подхода" value={e.step} step={0.5} min={0.5} onChange={(step) => patch({ step })} />
      )}
      <label className="field">Подсказка по технике
        <textarea rows={3} value={e.hint} onChange={(x) => patch({ hint: x.target.value })} />
      </label>
      <button className="primary" onClick={() => save()}>Сохранить</button>
      {!isNew && (
        <button className="secondary" onClick={() => save(!e.hidden)}>{e.hidden ? 'Вернуть в список' : 'Скрыть из списка'}</button>
      )}
      {!isNew && (isCustom(e.id) ? (
        <ConfirmButton key={used} label={used ? `Удалить вместе с записями (${setsWord(used)})` : 'Удалить упражнение'}
          confirm="Нажмите ещё раз, чтобы удалить навсегда" onConfirm={async () => { await deleteExercise(e.id); onClose(); toast('Упражнение удалено') }} />
      ) : <p className="muted">Встроенное упражнение можно только скрыть.</p>)}
    </Sheet>
  )
}
