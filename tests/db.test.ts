import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { makeBackup, parseBackup, restoreBackup } from '../src/backup'
import { addSet, changeWhen, db, deleteExercise, deleteSet, deleteWorkout, saveExercise, finishWorkout, getActive, getRest, openExercise, seedMissing, shiftRest, startWorkout, updateSettings } from '../src/db'

const v = { weight: 10, reps: 12, band: null, seconds: null }
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await seedMissing()
})

it('повторный запуск не затирает изменённые упражнения', async () => {
  await db.exercises.update('db-curl', { name: 'Моё название', hidden: true })
  await db.exercises.delete('dips')
  await seedMissing()
  expect(await db.exercises.get('db-curl')).toMatchObject({ name: 'Моё название', hidden: true })
  expect(await db.exercises.get('dips')).toBeTruthy()
})

it('тренировка: старт один раз, подход запускает отдых, конец сохраняет', async () => {
  await Promise.all([startWorkout('home'), startWorkout('home')])
  expect(await db.workouts.count()).toBe(1)
  const w = (await getActive())!
  await openExercise(w.id, 'db-curl')
  await openExercise(w.id, 'db-press') // без подходов: в историю не попадёт
  await updateSettings({ restSeconds: 60 })
  await addSet(w.id, 'db-curl', v)
  const r = (await getRest())!
  expect(r.endsAt - Date.now()).toBeGreaterThan(59_000)
  await shiftRest(15)
  expect((await getRest())!.endsAt).toBe(r.endsAt + 15_000)
  await finishWorkout(w.id, ' ок ')
  expect(await getActive()).toBeNull()
  expect(await getRest()).toBeNull()
  expect(await db.workouts.get(w.id)).toMatchObject({ note: 'ок', exerciseIds: ['db-curl'] })
})

it('пустая тренировка не остаётся в истории', async () => {
  await startWorkout('gym')
  await finishWorkout((await getActive())!.id, '')
  expect(await db.workouts.count()).toBe(0)
})

it('копия восстанавливается без потерь', async () => {
  await startWorkout('home')
  const w = (await getActive())!
  await openExercise(w.id, 'db-curl')
  await addSet(w.id, 'db-curl', v)
  await updateSettings({ weeklyTarget: 8 })
  const a = await makeBackup()
  await Promise.all(db.tables.map((t) => t.clear()))
  await restoreBackup(parseBackup(JSON.stringify(a)))
  const b = await makeBackup()
  expect({ ...b, exportedAt: 0, settings: { ...b.settings, lastBackupAt: null } }).toEqual({ ...a, exportedAt: 0 })
})

it('испорченная или чужая копия отклоняется', async () => {
  await startWorkout('home')
  const w = (await getActive())!
  await addSet(w.id, 'db-curl', v)
  const a = await makeBackup()
  expect(() => parseBackup('{')).toThrow('не удалось прочитать')
  expect(() => parseBackup('{"app":"x"}')).toThrow('не из трекера')
  expect(() => parseBackup(JSON.stringify({ ...a, version: 4 }))).toThrow('более новой')
  for (const broken of [
    { ...a, workouts: [] }, { ...a, sets: [...a.sets, ...a.sets] }, { ...a, sets: [{ ...a.sets[0], reps: '12' }] },
    { ...a, exercises: [{ ...a.exercises[0], primary: ['x'] }] }, { ...a, settings: { ...a.settings, equipment: {} } },
  ]) expect(() => parseBackup(JSON.stringify(broken))).toThrow('повреждён')
})

it('запись после тренировки: своя дата, без таймера', async () => {
  const startedAt = Date.now() - 3 * 86400_000
  await startWorkout('home', { mode: 'after', startedAt, minutes: 45 })
  const w = (await getActive())!
  await openExercise(w.id, 'db-curl')
  await addSet(w.id, 'db-curl', v)
  await addSet(w.id, 'db-curl', v)
  expect(await getRest()).toBeNull()
  await finishWorkout(w.id, '')
  expect((await db.workouts.get(w.id))!.finishedAt).toBe(startedAt + 45 * 60_000)
  expect((await db.sets.orderBy('createdAt').toArray()).map((s) => s.createdAt - startedAt)).toEqual([1000, 2000])
  await changeWhen(w.id, startedAt - 86400_000, 30)
  expect((await db.sets.orderBy('createdAt').first())!.createdAt).toBe(startedAt - 86400_000 + 1000)
})

it('идущую тренировку можно перевести в запись после', async () => {
  await startWorkout('home')
  const w = (await getActive())!
  await addSet(w.id, 'db-curl', v)
  await changeWhen(w.id, 1_000_000, 20)
  expect(await getRest()).toBeNull()
  expect(await getActive()).toMatchObject({ mode: 'after', startedAt: 1_000_000, minutes: 20 })
  expect((await db.sets.toArray())[0].createdAt).toBe(1_001_000)
})

it('своё упражнение удаляется с записями, встроенное нет', async () => {
  const mine = { ...(await db.exercises.get('db-curl'))!, id: 'my-1' }
  await db.exercises.add(mine)
  await startWorkout('home')
  const w = (await getActive())!
  for (const id of ['my-1', 'db-curl']) { await openExercise(w.id, id); await addSet(w.id, id, v) }
  await finishWorkout(w.id, '')
  await deleteExercise('my-1')
  expect(await db.workouts.get(w.id)).toMatchObject({ exerciseIds: ['db-curl'] })
  expect(await db.sets.count()).toBe(1)
  await expect(deleteExercise('db-curl')).rejects.toThrow()
  parseBackup(JSON.stringify(await makeBackup())) // ссылки не нарушены
})

it('смена типа дописывает вес только туда, где его не было', async () => {
  await startWorkout('home')
  const w = (await getActive())!
  await addSet(w.id, 'bw-pushup', { ...v, weight: null })
  await addSet(w.id, 'bw-pushup', { ...v, weight: 5 })
  await saveExercise({ ...(await db.exercises.get('bw-pushup'))!, type: 'weight' }, 12)
  expect((await db.sets.orderBy('createdAt').toArray()).map((s) => s.weight).sort()).toEqual([12, 5])
})

it('копия первой версии открывается, мышцы уточняются', async () => {
  const b = await makeBackup()
  const old = JSON.parse(JSON.stringify({ ...b, version: 1, settings: {} }))
  old.workouts = [{ id: 'w', startedAt: 1, finishedAt: 2, place: 'home', note: '', exerciseIds: ['db-hammer'], currentExerciseId: null }]
  Object.assign(old.exercises.find((e: { id: string }) => e.id === 'db-hammer'), { secondary: [] })
  Object.assign(old.exercises.find((e: { id: string }) => e.id === 'bw-side-plank'), { primary: ['abs'], secondary: ['lowback'] })
  Object.assign(old.exercises.find((e: { id: string }) => e.id === 'db-row'), { primary: ['chest'], secondary: [] })
  const r = parseBackup(JSON.stringify(old))
  expect(r.workouts[0]).toMatchObject({ mode: 'live', minutes: 0 })
  expect(r.exercises.find((e) => e.id === 'db-hammer')!.secondary).toEqual(['forearms'])
  expect(r.exercises.find((e) => e.id === 'bw-side-plank')!.primary).toEqual(['obliques'])
  expect(r.exercises.find((e) => e.id === 'db-row')!.primary).toEqual(['chest']) // изменённое вами не трогаем
})

it('удаление подхода из законченной тренировки убирает опустевшее', async () => {
  await startWorkout('home')
  const w = (await getActive())!
  for (const id of ['db-press', 'db-curl']) { await openExercise(w.id, id); await addSet(w.id, id, v) }
  await finishWorkout(w.id, '')
  const sets = await db.sets.toArray()
  await deleteSet(sets.find((s) => s.exerciseId === 'db-press')!.id)
  expect((await db.workouts.get(w.id))!.exerciseIds).toEqual(['db-curl'])
  await deleteSet(sets.find((s) => s.exerciseId === 'db-curl')!.id)
  expect(await db.workouts.count()).toBe(0)
})

it('удаление тренировки и настройки нормы', async () => {
  await startWorkout('home')
  const w = (await getActive())!
  const id = await addSet(w.id, 'db-curl', v)
  expect(await db.sets.get(id)).toBeTruthy()
  await finishWorkout(w.id, '')
  // Копии до появления выбора мышц для нормы открываются с обычным набором
  const old = await makeBackup()
  const { targets, ...settings } = old.settings
  expect(targets).toContain('chest')
  expect(parseBackup(JSON.stringify({ ...old, settings })).settings.targets).toEqual(targets)
  expect(() => parseBackup(JSON.stringify({ ...old, settings: { ...settings, targets: ['хвост'] } }))).toThrow('повреждён')
  await deleteWorkout(w.id)
  expect([await db.workouts.count(), await db.sets.count()]).toEqual([0, 0])
})
