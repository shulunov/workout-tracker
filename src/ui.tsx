import { useEffect, useState, type ReactNode } from 'react'
import { num, parseNum } from './logic'

let show: (text: string) => void = () => {}
export const toast = (text: string) => show(text)

export function Toasts() {
  const [text, setText] = useState('')
  useEffect(() => {
    show = setText
    const failed = (e: PromiseRejectionEvent) => {
      console.error(e.reason)
      setText('Не получилось сохранить. Попробуйте ещё раз.')
    }
    window.addEventListener('unhandledrejection', failed)
    return () => window.removeEventListener('unhandledrejection', failed)
  }, [])
  useEffect(() => {
    if (!text) return
    const t = setTimeout(() => setText(''), 4000)
    return () => clearTimeout(t)
  }, [text])
  return <div role="status" className="toast-area">{text && <div className="toast">{text}</div>}</div>
}

export function useNow(ms: number) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const t = setInterval(tick, ms)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick) }
  }, [ms])
  return now
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <header><h2>{title}</h2><button className="icon" onClick={onClose} aria-label="Закрыть">✕</button></header>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  )
}

interface StepperProps {
  label: string
  value: number
  step: number
  onChange: (v: number) => void
  min?: number
  integer?: boolean
}
export function Stepper({ label, value, step, onChange, min = 0, integer = false }: StepperProps) {
  const [text, setText] = useState<string | null>(null) // null: поле не редактируется
  const set = (v: number) => { setText(null); onChange(Math.max(min, Math.round(v * 100) / 100)) }
  return (
    <div className="stepper">
      <span className="label">{label}</span>
      <div className="stepper-row">
        <button onClick={() => set(value - step)} disabled={value <= min} aria-label={`${label}: меньше`}>−</button>
        <input
          aria-label={label}
          inputMode={integer ? 'numeric' : 'decimal'}
          value={text ?? num(value)}
          // При касании поле очищается, старое значение видно серым: новое число вводится сразу
          placeholder={num(value)}
          onFocus={() => setText('')}
          onChange={(e) => {
            setText(e.target.value)
            const v = parseNum(e.target.value)
            if (v !== null && v >= min && v < 100000) onChange(integer ? Math.round(v) : v)
          }}
          onBlur={() => setText(null)}
        />
        <button onClick={() => set(value + step)} aria-label={`${label}: больше`}>+</button>
      </div>
    </div>
  )
}

interface ChipsProps<K extends string | number> {
  options: Record<K, string>
  order: K[]
  selected: K[]
  onToggle: (k: K) => void
}
export function Chips<K extends string | number>({ options, order, selected, onToggle }: ChipsProps<K>) {
  return (
    <div className="chips">
      {order.map((k) => (
        <button key={k} className="chip" aria-pressed={selected.includes(k)} onClick={() => onToggle(k)}>{options[k]}</button>
      ))}
    </div>
  )
}
export const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x])

/** Опасное действие: срабатывает со второго нажатия */
export function ConfirmButton({ label, confirm, onConfirm }: { label: string; confirm: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(t)
  }, [armed])
  return (
    <button className={armed ? 'danger armed' : 'danger'} onClick={() => (armed ? onConfirm() : setArmed(true))}>
      {armed ? confirm : label}
    </button>
  )
}
