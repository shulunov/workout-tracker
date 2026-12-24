import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { ExerciseList } from './Exercises'
import { unlockSound } from './sound'
import { Toasts } from './ui'
import { RestBar, WorkoutScreen } from './Workout'

const TABS = ['Тренировка', 'Календарь', 'Прогресс', 'Упражнения'] as const
type Tab = (typeof TABS)[number]
const ICONS: Record<Tab, string> = {
  Тренировка: 'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12',
  Календарь: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  Прогресс: 'M4 20V4M4 20h16M7 15l4-5 3 3 6-7',
  Упражнения: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
}

function UpdateBanner() {
  const { needRefresh: [ready], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (reg) document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) void reg.update().catch(() => {})
      })
    },
  })
  if (!ready) return null
  return <div className="update"><span>Есть новая версия. Данные сохранятся.</span>
    <button className="secondary small" onClick={() => updateServiceWorker(true)}>Обновить</button></div>
}

export function App() {
  const [tab, setTab] = useState<Tab>('Тренировка')
  useEffect(() => {
    document.addEventListener('click', unlockSound, true)
    return () => document.removeEventListener('click', unlockSound, true)
  }, [])
  return (
    <div className="app">
      <UpdateBanner />
      <main key={tab}>
        {tab === 'Тренировка' && <WorkoutScreen />}
        {tab === 'Упражнения' && <div className="page"><h1>Упражнения</h1><ExerciseList /></div>}
        {(tab === 'Календарь' || tab === 'Прогресс') && (
          <div className="page"><h1>{tab}</h1><p className="empty">Этот раздел появится на следующем этапе. Тренировки уже сохраняются и попадут сюда.</p></div>
        )}
      </main>
      <RestBar />
      <nav>
        {TABS.map((t) => (
          <button key={t} aria-current={t === tab ? 'page' : undefined} onClick={() => setTab(t)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[t]} /></svg>{t}
          </button>
        ))}
      </nav>
      <Toasts />
    </div>
  )
}
