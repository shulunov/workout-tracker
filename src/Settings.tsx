import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { parseBackup, restoreBackup, shareBackup, shareCsv, type Backup } from './backup'
import { db, getSettings, updateSettings } from './db'
import { EQUIPMENT, PLACES, keys } from './labels'
import { plural, setsWord } from './logic'
import { beep } from './sound'
import type { Place } from './types'
import { Chips, ConfirmButton, Sheet, Stepper, toast, toggle } from './ui'

const workoutsWord = (n: number) => plural(n, 'тренировка', 'тренировки', 'тренировок')

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const s = useLiveQuery(getSettings)
  const count = useLiveQuery(async () => ({ w: await db.workouts.count(), s: await db.sets.count() }))
  const [place, setPlace] = useState<Place | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [incoming, setIncoming] = useState<Backup | null>(null)
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => { void navigator.storage?.persisted?.().then(setPersisted).catch(() => {}) }, [])
  if (!s || !count) return null
  const p = place ?? s.place
  return (
    <Sheet title="Настройки" onClose={onClose}>
      <h3>Мой инвентарь</h3>
      <Chips options={PLACES} order={keys(PLACES)} selected={[p]} onToggle={setPlace} />
      <p className="muted">Что доступно ({PLACES[p].toLowerCase()}):</p>
      <Chips options={EQUIPMENT} order={keys(EQUIPMENT).filter((k) => k !== 'none')} selected={s.equipment[p]}
        onToggle={(k) => updateSettings({ equipment: { ...s.equipment, [p]: toggle(s.equipment[p], k) } })} />

      <h3>Сигнал таймера</h3>
      <label className="check"><input type="checkbox" checked={s.soundInSilentMode}
        onChange={(e) => updateSettings({ soundInSilentMode: e.target.checked })} />
        Звук даже в беззвучном режиме (может остановить музыку)</label>
      <button className="secondary" onClick={() => beep(s.soundInSilentMode)}>Проверить звук</button>

      <h3>Копия данных</h3>
      <p>На телефоне: {workoutsWord(count.w)}, {setsWord(count.s)}.<br />
        Последняя копия: {s.lastBackupAt ? new Date(s.lastBackupAt).toLocaleDateString('ru-RU') : 'ещё не делали'}.</p>
      <button className="primary" onClick={async () => { if (await shareBackup()) toast('Копия готова') }}>Сделать копию</button>
      <Stepper label="Напоминать о копии, раз в … дней" value={s.backupEveryDays} step={1} min={1} integer
        onChange={(backupEveryDays) => updateSettings({ backupEveryDays })} />
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={async (e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (!f) return
        try { setIncoming(parseBackup(await f.text())) } catch (err) { toast(err instanceof Error ? err.message : 'Файл не прочитан') }
      }} />
      <button className="secondary" onClick={() => file.current?.click()}>Восстановить из копии</button>
      <button className="secondary" onClick={async () => { if (await shareCsv()) toast('Таблица готова') }}>История таблицей для Excel (CSV)</button>
      {persisted !== null && <p className="muted">{persisted ? 'Постоянное хранение включено.' : 'Постоянное хранение пока не включено, поэтому делайте копии.'}</p>}

      {incoming && (
        <Sheet title="Восстановить копию?" onClose={() => setIncoming(null)}>
          <p>Копия от {new Date(incoming.exportedAt).toLocaleDateString('ru-RU')}: {workoutsWord(incoming.workouts.length)}, {setsWord(incoming.sets.length)}.</p>
          <p>Она <b>заменит</b> всё, что сейчас на телефоне: {workoutsWord(count.w)}, {setsWord(count.s)}.</p>
          <ConfirmButton label="Заменить данные" confirm="Нажмите ещё раз, чтобы заменить" onConfirm={async () => {
            await restoreBackup(incoming); setIncoming(null); onClose(); toast('Данные восстановлены')
          }} />
          <button className="secondary" onClick={() => setIncoming(null)}>Отмена</button>
        </Sheet>
      )}
    </Sheet>
  )
}
