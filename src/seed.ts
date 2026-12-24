import type { Equipment, Exercise, Muscle, Place, RecordType, WeightMeaning } from './types'

const H: Place[] = ['home', 'gym']
const ALL: Place[] = ['home', 'outdoor', 'gym']
const OUT: Place[] = ['outdoor', 'gym']

interface Extra { side?: boolean; load?: WeightMeaning; step?: number }
const ex = (
  id: string, name: string, equipment: Equipment[], places: Place[], type: RecordType,
  primary: Muscle[], secondary: Muscle[], hint: string, x: Extra = {},
): Exercise => ({
  id, name, equipment, places, type, primary, secondary, hint,
  perSide: x.side ?? false, weightMeaning: x.load ?? null, step: x.step ?? 1, hidden: false,
})
const one: Extra = { load: 'one' }
const oneSide: Extra = { load: 'one', side: true }

/** id встроенных упражнений менять нельзя: на них ссылаются записанные подходы */
export const SEED: Exercise[] = [
  // Гантели
  ex('db-bench', 'Жим гантелей лёжа', ['dumbbell', 'bench'], H, 'weight', ['chest'], ['triceps', 'shoulders'], 'Лопатки сведены, локти под углом около 45° к корпусу.', one),
  ex('db-floor-press', 'Жим гантелей с пола', ['dumbbell'], H, 'weight', ['chest'], ['triceps', 'shoulders'], 'Мягко коснитесь пола локтями, секундная пауза, жим.', one),
  ex('db-fly', 'Разведение гантелей лёжа', ['dumbbell', 'bench'], H, 'weight', ['chest'], ['shoulders'], 'Локти чуть согнуты, опускайте до лёгкого растяжения.', one),
  ex('db-row', 'Тяга гантели к поясу', ['dumbbell', 'bench'], H, 'weight', ['back'], ['rhomboids', 'biceps'], 'Спина прямая, тяните локоть к тазу, а не вверх.', oneSide),
  ex('db-pullover', 'Пуловер с гантелью', ['dumbbell', 'bench'], H, 'weight', ['back'], ['chest', 'triceps'], 'Рёбра не задирайте, движение только в плечах.', one),
  ex('db-press', 'Жим гантелей стоя', ['dumbbell'], H, 'weight', ['shoulders'], ['triceps'], 'Напрягите пресс и ягодицы, не прогибайтесь в пояснице.', one),
  ex('db-lateral', 'Махи гантелями в стороны', ['dumbbell'], H, 'weight', ['shoulders'], [], 'Поднимайте до уровня плеч, без раскачки.', one),
  ex('db-rear-fly', 'Махи в наклоне', ['dumbbell'], H, 'weight', ['rearDelts'], ['back', 'traps'], 'Наклон с прямой спиной, ведите локти в стороны.', one),
  ex('db-curl', 'Сгибания с гантелями', ['dumbbell'], H, 'weight', ['biceps'], [], 'Локти прижаты к корпусу, опускайте медленно.', one),
  ex('db-hammer', 'Молотковые сгибания', ['dumbbell'], H, 'weight', ['biceps'], ['forearms'], 'Ладони смотрят друг на друга, корпус неподвижен.', one),
  ex('db-french', 'Разгибание гантели из-за головы', ['dumbbell'], H, 'weight', ['triceps'], [], 'Держите одну гантель двумя руками, локти смотрят вверх.', one),
  ex('db-goblet', 'Приседания с гантелью у груди', ['dumbbell'], H, 'weight', ['quads'], ['glutes', 'abs'], 'Спина прямая, колени идут по направлению носков.', one),
  ex('db-bulgarian', 'Болгарские выпады с гантелями', ['dumbbell', 'bench'], H, 'weight', ['quads', 'glutes'], ['hams', 'abductors'], 'Задняя нога на опоре, вес на пятке передней ноги.', oneSide),
  ex('db-lunge', 'Обратные выпады с гантелями', ['dumbbell'], H, 'weight', ['quads', 'glutes'], ['hams'], 'Шаг назад, заднее колено опускайте почти до пола.', oneSide),
  ex('db-rdl', 'Румынская тяга с гантелями', ['dumbbell'], H, 'weight', ['hams'], ['glutes', 'lowback'], 'Таз назад, гантели скользят вдоль ног, спина прямая.', one),
  ex('db-single-rdl', 'Румынская тяга на одной ноге', ['dumbbell'], H, 'weight', ['hams'], ['glutes', 'lowback', 'abductors'], 'Таз не разворачивайте, колено опорной ноги чуть согнуто.', oneSide),
  ex('db-hip-thrust', 'Ягодичный мост с гантелью', ['dumbbell', 'bench'], H, 'weight', ['glutes'], ['hams'], 'Лопатки на опоре, вверху сожмите ягодицы на секунду.', one),
  ex('db-calf', 'Подъём на носок с гантелью', ['dumbbell'], H, 'weight', ['calves'], [], 'Полная амплитуда, вверху пауза на секунду.', oneSide),
  ex('db-shrug', 'Шраги с гантелями', ['dumbbell'], H, 'weight', ['traps'], ['forearms'], 'Тяните плечи прямо вверх к ушам, без вращения.', one),
  ex('db-wrist', 'Сгибание запястий с гантелями', ['dumbbell'], H, 'weight', ['forearms'], [], 'Предплечья лежат на бёдрах, двигаются только кисти.', one),
  ex('db-sumo', 'Приседания сумо с гантелью', ['dumbbell'], H, 'weight', ['adductors', 'glutes'], ['quads'], 'Стопы широко, носки врозь, колени идут за носками.', one),
  // Гиря
  ex('kb-swing', 'Махи гирей', ['kettlebell'], ALL, 'weight', ['glutes', 'hams'], ['lowback', 'abs'], 'Толчок тазом, руки только держат гирю.', { step: 2 }),
  ex('kb-goblet', 'Приседания с гирей у груди', ['kettlebell'], ALL, 'weight', ['quads'], ['glutes', 'abs'], 'Локти вниз, спина прямая, пятки на полу.', { step: 2 }),
  ex('kb-press', 'Жим гири стоя', ['kettlebell'], ALL, 'weight', ['shoulders'], ['triceps', 'abs'], 'Запястье прямое, корпус не отклоняйте.', { step: 2, side: true }),
  ex('kb-row', 'Тяга гири в наклоне', ['kettlebell'], ALL, 'weight', ['back'], ['rhomboids', 'biceps'], 'Спина прямая, тяните локоть к тазу.', { step: 2, side: true }),
  ex('kb-deadlift', 'Становая тяга с гирей', ['kettlebell'], ALL, 'weight', ['glutes', 'hams'], ['lowback'], 'Гиря между стоп, спина прямая, толкайте пол ногами.', { step: 2 }),
  // Свой вес
  ex('bw-pushup', 'Отжимания от пола', ['none'], ALL, 'bodyweight', ['chest'], ['triceps', 'shoulders'], 'Тело прямое, локти под углом около 45°.'),
  ex('bw-diamond', 'Отжимания узким хватом', ['none'], ALL, 'bodyweight', ['triceps'], ['chest', 'shoulders'], 'Ладони под грудью, локти вдоль корпуса.'),
  ex('bw-pike', 'Отжимания уголком', ['none'], ALL, 'bodyweight', ['shoulders'], ['triceps'], 'Таз высоко, опускайте голову вперёд между ладоней.'),
  ex('bw-bulgarian', 'Болгарские выпады', ['bench'], ALL, 'bodyweight', ['quads', 'glutes'], ['hams', 'abductors'], 'Задняя нога на опоре, опускайтесь за 3 секунды.', { side: true }),
  ex('bw-single-squat', 'Приседания на одной ноге к опоре', ['bench'], ALL, 'bodyweight', ['quads'], ['glutes', 'hams', 'abductors'], 'Медленно коснитесь опоры и встаньте без рывка.', { side: true }),
  ex('bw-single-bridge', 'Ягодичный мост на одной ноге', ['none'], ALL, 'bodyweight', ['glutes'], ['hams'], 'Таз держите ровно, вверху пауза на секунду.', { side: true }),
  ex('bw-nordic', 'Нордические сгибания', ['bench'], H, 'bodyweight', ['hams'], ['glutes'], 'Закрепите стопы, опускайтесь медленно, страхуйтесь руками.'),
  ex('bw-calf', 'Подъём на носок одной ногой', ['none'], ALL, 'bodyweight', ['calves'], [], 'Лучше со ступеньки, пятка опускается ниже носка.', { side: true }),
  ex('bw-legraise-floor', 'Подъём ног лёжа', ['none'], ALL, 'bodyweight', ['abs'], ['hipFlexors'], 'Поясница прижата к полу всё время.'),
  ex('bw-crunch', 'Скручивания', ['none'], ALL, 'bodyweight', ['abs'], [], 'Тянитесь рёбрами к тазу, не тяните шею руками.'),
  ex('bw-bicycle', 'Скручивания велосипед', ['none'], ALL, 'bodyweight', ['obliques'], ['abs'], 'Тяните плечо к противоположному колену, не спешите.', { side: true }),
  ex('bw-side-lunge', 'Выпады в сторону', ['none'], ALL, 'bodyweight', ['adductors'], ['quads', 'glutes'], 'Таз назад, вторая нога прямая, пятка на полу.', { side: true }),
  ex('bw-superman', 'Подъём корпуса лёжа на животе', ['none'], ALL, 'bodyweight', ['lowback'], ['glutes'], 'Поднимайтесь невысоко, шея продолжает спину.'),
  ex('bw-plank', 'Планка', ['none'], ALL, 'time', ['deepCore', 'abs'], ['lowback', 'shoulders', 'serratus'], 'Тело прямое, ягодицы и пресс напряжены.'),
  ex('bw-side-plank', 'Боковая планка', ['none'], ALL, 'time', ['obliques'], ['deepCore', 'abductors', 'abs'], 'Локоть под плечом, таз не провисает.', { side: true }),
  ex('bw-wall-sit', 'Стульчик у стены', ['none'], ALL, 'time', ['quads'], ['glutes'], 'Бёдра параллельны полу, спина прижата к стене.'),
  // Кор и стабилизаторы
  ex('bw-deadbug', 'Мёртвый жук', ['none'], ALL, 'bodyweight', ['deepCore'], ['abs', 'hipFlexors'], 'Поясница прижата к полу, опускайте руку и другую ногу на выдохе.', { side: true }),
  ex('bw-birddog', 'Птица-собака', ['none'], ALL, 'bodyweight', ['deepCore'], ['lowback', 'glutes'], 'На четвереньках тяните руку и другую ногу, таз неподвижен.', { side: true }),
  ex('kb-suitcase', 'Ходьба с гирей в одной руке', ['kettlebell'], ALL, 'weighttime', ['obliques', 'deepCore'], ['forearms', 'traps', 'abductors'], 'Идите ровно, корпус не наклоняйте к гире.', { step: 2, side: true }),
  ex('band-pallof', 'Жим резинки перед собой стоя боком', ['band'], ALL, 'band', ['deepCore'], ['obliques'], 'Резинка тянет вбок, корпус не поворачивайте.', { side: true }),
  ex('bw-scap-pushup', 'Отжимания лопатками', ['none'], ALL, 'bodyweight', ['serratus'], ['deepCore'], 'Руки прямые, сводите и разводите только лопатки.'),
  ex('band-rotation', 'Разворот плеча наружу с резинкой', ['band'], ALL, 'band', ['rotatorCuff'], ['rearDelts'], 'Локоть прижат к боку и согнут под 90°, движение медленное.', { side: true }),
  ex('band-walk', 'Шаги в сторону с резинкой', ['band'], ALL, 'band', ['abductors'], ['glutes'], 'Резинка выше колен, колени не заваливайте внутрь.', { side: true }),
  ex('bw-side-leg', 'Подъём ноги лёжа на боку', ['none'], ALL, 'bodyweight', ['abductors'], ['glutes'], 'Носок смотрит вперёд, таз не отклоняйте назад.', { side: true }),
  ex('bw-knee-hold', 'Удержание колена стоя', ['none'], ALL, 'time', ['hipFlexors'], ['deepCore', 'abductors'], 'Колено выше таза, спина прямая, без опоры, если получается.', { side: true }),
  ex('bw-tibialis', 'Подъём носков у стены', ['none'], ALL, 'bodyweight', ['shins'], [], 'Спина у стены, стопы чуть впереди, тяните носки к себе.'),
  ex('bw-neck', 'Удержание головы с сопротивлением руки', ['none'], ALL, 'time', ['neck'], [], 'Давите ладонью мягко, голова неподвижна, без боли.', { side: true }),
  // Резинки
  ex('band-row', 'Тяга резинки к поясу', ['band'], ALL, 'band', ['back'], ['rhomboids', 'biceps'], 'Сведите лопатки, задержитесь на секунду.'),
  ex('band-pulldown', 'Тяга резинки сверху', ['band', 'pullup'], ALL, 'band', ['back'], ['biceps'], 'Резинка закреплена сверху, тяните локти к рёбрам.'),
  ex('band-face', 'Тяга резинки к лицу', ['band'], ALL, 'band', ['rearDelts'], ['rotatorCuff', 'rhomboids', 'traps'], 'Тяните к глазам, локти в стороны.'),
  ex('band-apart', 'Разведение резинки перед собой', ['band'], ALL, 'band', ['rearDelts', 'rhomboids'], ['traps'], 'Руки почти прямые, плечи не поднимайте.'),
  ex('band-curl', 'Сгибания рук с резинкой', ['band'], ALL, 'band', ['biceps'], [], 'Локти прижаты, возвращайтесь медленно.'),
  ex('band-triceps', 'Разгибание рук с резинкой', ['band', 'pullup'], ALL, 'band', ['triceps'], [], 'Резинка сверху, двигаются только предплечья.'),
  ex('band-goodmorning', 'Наклоны с резинкой', ['band'], ALL, 'band', ['hams', 'lowback'], ['glutes'], 'Таз назад, спина прямая, колени чуть согнуты.'),
  // Турник и брусья
  ex('bar-pullup', 'Подтягивания', ['pullup'], ALL, 'bodyweight', ['back'], ['biceps', 'forearms'], 'Начните с опускания плеч, тянитесь грудью к перекладине.'),
  ex('bar-chinup', 'Подтягивания обратным хватом', ['pullup'], ALL, 'bodyweight', ['back', 'biceps'], [], 'Ладони к себе, опускайтесь полностью и плавно.'),
  ex('bar-legraise', 'Подъём ног в висе', ['pullup'], ALL, 'bodyweight', ['abs'], ['hipFlexors'], 'Не раскачивайтесь, подкручивайте таз вверх.'),
  ex('dips', 'Отжимания на брусьях', ['dips'], OUT, 'bodyweight', ['chest', 'triceps'], ['shoulders'], 'Плечи не поднимайте, опускайтесь до угла 90° в локтях.'),
  ex('dips-knee', 'Подъём коленей на брусьях', ['dips'], OUT, 'bodyweight', ['abs'], ['hipFlexors'], 'Упор на прямых руках, колени тяните к груди.'),
]

/** Мышцы встроенных упражнений в прошлых версиях приложения: «основные|вспомогательные» */
const OLD_MUSCLES: Record<string, string[]> = {
  'db-rear-fly': ['shoulders|back'],
  'db-hammer': ['biceps|'],
  'bw-side-plank': ['abs|lowback', 'obliques|abs'],
  'band-face': ['shoulders|back', 'rearDelts|shoulders,traps'],
  'band-apart': ['shoulders|back', 'rearDelts|back,traps'],
  'bar-pullup': ['back|biceps'],
  'bw-plank': ['abs|lowback,shoulders'],
  'bar-legraise': ['abs|'],
  'bw-legraise-floor': ['abs|'],
  'dips-knee': ['abs|'],
  'db-row': ['back|biceps'],
  'kb-row': ['back|biceps'],
  'band-row': ['back|biceps'],
  'bw-single-squat': ['quads|glutes,hams'],
  'db-bulgarian': ['quads,glutes|hams'],
  'bw-bulgarian': ['quads,glutes|hams'],
  'db-single-rdl': ['hams|glutes,lowback'],
}
/** Уточняет мышцы встроенного упражнения, только если пользователь их не менял */
export function upgradeMuscles(e: Exercise): Exercise {
  if (!OLD_MUSCLES[e.id]?.includes(`${e.primary.join()}|${e.secondary.join()}`)) return e
  const { primary, secondary } = SEED.find((x) => x.id === e.id)!
  return { ...e, primary, secondary }
}
