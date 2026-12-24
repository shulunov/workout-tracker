import type { Equipment, Mode, Muscle, Place, RecordType } from './types'

export const MODES: Record<Mode, string> = { live: 'Во время', after: 'После' }
export const PLACES: Record<Place, string> = { home: 'Дом', outdoor: 'Улица', gym: 'Зал' }
export const EQUIPMENT: Record<Equipment, string> = {
  none: 'Без инвентаря', dumbbell: 'Гантели', kettlebell: 'Гиря', band: 'Резинка', pullup: 'Турник',
  dips: 'Брусья', bench: 'Скамья или опора', barbell: 'Штанга', machine: 'Тренажёр',
}
export const MUSCLES: Record<Muscle, string> = {
  chest: 'Грудь', shoulders: 'Плечи', rearDelts: 'Задняя дельта',
  rotatorCuff: 'Вращатели плеча (стабилизаторы)', serratus: 'Передняя зубчатая (стабилизатор лопатки)',
  back: 'Спина', rhomboids: 'Ромбовидные (между лопатками)', traps: 'Трапеции', neck: 'Шея',
  biceps: 'Бицепс', triceps: 'Трицепс', forearms: 'Предплечья',
  abs: 'Пресс', obliques: 'Косые мышцы живота', deepCore: 'Глубокий кор (стабилизаторы корпуса)',
  lowback: 'Поясница', hipFlexors: 'Сгибатели бедра',
  glutes: 'Ягодицы', abductors: 'Средняя ягодичная (стабилизатор таза)', quads: 'Квадрицепс',
  hams: 'Задняя поверхность бедра', adductors: 'Внутренняя поверхность бедра',
  calves: 'Икры', shins: 'Голень спереди и стопа',
}
/** Группы для удобного выбора: каждая мышца встречается ровно один раз */
export const MUSCLE_SECTIONS: [string, Muscle[]][] = [
  ['Грудь и плечи', ['chest', 'shoulders', 'rearDelts', 'rotatorCuff', 'serratus']],
  ['Спина и шея', ['back', 'rhomboids', 'traps', 'neck']],
  ['Руки', ['biceps', 'triceps', 'forearms']],
  ['Кор', ['abs', 'obliques', 'deepCore', 'lowback', 'hipFlexors']],
  ['Ноги и таз', ['glutes', 'abductors', 'quads', 'hams', 'adductors', 'calves', 'shins']],
]
/** Группы, для которых норма включена сразу. Остальные просто считаются, норму можно включить */
export const MAIN_MUSCLES: Muscle[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'abs', 'lowback', 'glutes', 'quads', 'hams', 'calves']
export const TYPES: Record<RecordType, string> = {
  weight: 'Вес + повторения', bodyweight: 'Свой вес + повторения', band: 'Резинка + повторения', time: 'Время', weighttime: 'Вес + время',
}
export const BANDS: Record<number, string> = {
  1: 'Очень лёгкая', 2: 'Лёгкая', 3: 'Средняя', 4: 'Тяжёлая', 5: 'Очень тяжёлая',
}
export const keys = <K extends string>(o: Record<K, unknown>) => Object.keys(o) as K[]
