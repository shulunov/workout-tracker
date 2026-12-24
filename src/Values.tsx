import { useState } from 'react'
import { BANDS } from './labels'
import { hasTime, hasWeight, weightLabel } from './logic'
import type { Exercise, SetValues } from './types'
import { Chips, Stepper } from './ui'

/** Поля подхода: набор зависит от типа записи */
export function ValuesInput({ exercise: e, value: v, onChange }: {
  exercise: Exercise; value: SetValues; onChange: (v: SetValues) => void
}) {
  const [extra, setExtra] = useState(false)
  const side = e.perSide ? ' на каждую сторону' : ''
  return (
    <>
      {hasWeight(e.type) && (
        <Stepper label={weightLabel(e)} value={v.weight ?? 0} step={e.step} onChange={(weight) => onChange({ ...v, weight })} />
      )}
      {e.type === 'bodyweight' && (v.weight !== null || extra ? (
        <Stepper label={weightLabel(e)} value={v.weight ?? 0} step={e.step} onChange={(w) => onChange({ ...v, weight: w || null })} />
      ) : (
        <button className="link" onClick={() => setExtra(true)}>+ Добавить отягощение</button>
      ))}
      {e.type === 'band' && (
        <div>
          <span className="label">Резинка</span>
          <Chips options={BANDS} order={[1, 2, 3, 4, 5]} selected={[v.band ?? 3]} onToggle={(band) => onChange({ ...v, band })} />
        </div>
      )}
      {hasTime(e.type) ? (
        <Stepper label={`Время, секунд${side}`} value={v.seconds ?? 0} step={5} integer onChange={(seconds) => onChange({ ...v, seconds })} />
      ) : (
        <Stepper label={`Повторения${side}`} value={v.reps ?? 0} step={1} integer onChange={(reps) => onChange({ ...v, reps })} />
      )}
    </>
  )
}
