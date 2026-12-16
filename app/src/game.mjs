import { combinedPiercing, effectiveResistance, solveOptimization, previewFight, runeDamage, loadoutSlots, RUNE_SLOTS, traceFight } from './optimization.mjs';
import { buildLessonReport, compareOutcome, verifyPracticeReport } from './lesson-report.mjs';
import { initAudio, playBattleSound, setBattleMix } from './audio.mjs';
import practiceScenarioData from './data/practice-scenario.json' with { type: 'json' };

const MAX_RUNES = 6;
const INITIAL_WIN_RATE = 0.10;

function solveLoadout(runes, hero, enemy, limit, exact = false, record = false) {
  return solveOptimization({ method: 'branches-and-bounds', input: { runes, hero, enemy, limit, exact, record } });
}

function solveRoute(input) {
  return solveOptimization({ method: 'bellman', input });
}

const initialRunes = [
  { id: 'heavy', name: 'Тяжёлый удар', type: 'physical', cost: 4, power: 30 },
  { id: 'spark', name: 'Искра', type: 'magic', cost: 3, power: 18 },
  { id: 'seal', name: 'Каменная печать', type: 'shield', cost: 2, power: 6 },
  { id: 'lance', name: 'Выпад', type: 'physical', cost: 1, power: 13 },
  { id: 'stance', name: 'Стальной наруч', type: 'guard', cost: 2, power: 2, initiative: 1 },
  { id: 'echo', name: 'Эхо', type: 'magic', cost: 1, power: 8 },
  { id: 'quickdraw', name: 'Стремительный клинок', type: 'physical', cost: 1, power: 7, opening: 5 },
  { id: 'ember-charm', name: 'Угольный талисман', type: 'magic', cost: 2, power: 9, opening: 4 },
];

const rewards = [
  { id: 'shatter', name: 'Разлом', type: 'physical', cost: 3, power: 26 },
  { id: 'nova', name: 'Сверхновая', type: 'magic', cost: 4, power: 34, opening: 8, unlockSector: 4 },
  { id: 'scythe', name: 'Жнец', type: 'physical', cost: 3, power: 25, pierce: 20, unlockSector: 4 },
  { id: 'rift', name: 'Разрез', type: 'physical', cost: 2, power: 15, pierce: 35 },
  { id: 'veil', name: 'Шёпот', type: 'magic', cost: 2, power: 14, pierce: 20 },
  { id: 'needle', name: 'Бронебойная игла', type: 'physical', cost: 1, power: 9, pierce: 30 },
  { id: 'arc', name: 'Грозовая дуга', type: 'magic', cost: 3, power: 14, pierce: 35 },
  { id: 'ash', name: 'Тлеющий уголь', type: 'magic', cost: 1, power: 6, pierce: 35 },
  { id: 'forge', name: 'Кузнечный молот', type: 'physical', cost: 5, power: 58, guard: 2, slotCost: 2, unlockSector: 7 },
  { id: 'aegis', name: 'Эгида', type: 'shield', cost: 3, power: 10, unlockSector: 4 },
  { id: 'mail', name: 'Кольчуга', type: 'guard', cost: 3, power: 5, unlockSector: 4 },
  { id: 'amulet', name: 'Охранный амулет', type: 'shield', cost: 1, power: 3 },
  { id: 'sabre', name: 'Зубчатый клинок', type: 'physical', cost: 2, power: 16, pierce: 30 },
  { id: 'glass-dagger', name: 'Стеклянный кинжал', type: 'physical', cost: 2, power: 10, opening: 10 },
  { id: 'frost', name: 'Ледяное ядро', type: 'magic', cost: 3, power: 13, shield: 5 },
  { id: 'sunstone', name: 'Солнечный камень', type: 'magic', cost: 2, power: 14, opening: 5 },
  { id: 'bark', name: 'Древесный щит', type: 'shield', cost: 2, power: 4, guard: 1 },
  { id: 'prism', name: 'Лунная призма', type: 'magic', cost: 2, power: 11, pierce: 40 },
  { id: 'mirror', name: 'Зеркальный щит', type: 'shield', cost: 4, power: 7, stun: true, unlockSector: 4 },
  { id: 'hourglass', name: 'Песочные часы', type: 'magic', cost: 3, power: 12, opening: 14, pierce: 25, unlockSector: 7 },
  { id: 'vanguard', name: 'Авангард', type: 'physical', cost: 3, power: 18, guard: 2, unlockSector: 4 },
  { id: 'rime', name: 'Иней', type: 'magic', cost: 3, power: 13, pierce: 25, shield: 2, unlockSector: 4 },
  { id: 'wardstone', name: 'Камень хранителя', type: 'shield', cost: 3, power: 6, guard: 2, unlockSector: 4 },
  { id: 'stormglass', name: 'Грозовое стекло', type: 'magic', cost: 4, power: 26, opening: 8, shield: 6, unlockSector: 4 },
  { id: 'dragonlance', name: 'Драконье копьё', type: 'physical', cost: 4, power: 28, pierce: 60, unlockSector: 7 },
  { id: 'starfall', name: 'Звездопад', type: 'magic', cost: 5, power: 27, opening: 12, pierce: 20, unlockSector: 7 },
  { id: 'last-stand', name: 'Последний рубеж', type: 'shield', cost: 3, power: 10, guard: 4, initiative: 2, slotCost: 2, unlockSector: 7 },
  { id: 'dawnsteel', name: 'Рассветная сталь', type: 'physical', cost: 4, power: 28, opening: 12, pierce: 20, unlockSector: 7 },
];

const recipes = [
  {
    parts: ['aegis', 'bark'],
    rune: { id: 'bastion', name: 'Бастион', type: 'shield', cost: 4, power: 11, guard: 4 },
    unlockSector: 7,
  },
  {
    parts: ['heavy', 'rift'],
    rune: { id: 'crusher', name: 'Крушитель', type: 'physical', cost: 5, power: 34, pierce: 40 },
    unlockSector: 4,
  },
  {
    parts: ['spark', 'arc'],
    rune: { id: 'thunder', name: 'Громовой захват', type: 'magic', cost: 5, power: 22, pierce: 30, stun: true },
    unlockSector: 4,
  },
  {
    parts: ['lance', 'needle'],
    rune: { id: 'ambush', name: 'Засада', type: 'physical', cost: 2, power: 12, pierce: 20, opening: 8 },
    unlockSector: 4,
  },
  {
    parts: ['echo', 'amulet'],
    rune: { id: 'echo-ward', name: 'Эхо-оберег', type: 'magic', cost: 2, power: 9, shield: 3 },
    unlockSector: 4,
  },
  {
    parts: ['shatter', 'mail'],
    rune: { id: 'iron-guard', name: 'Железный отпор', type: 'physical', cost: 5, power: 30, pierce: 20, guard: 4 },
    unlockSector: 7,
  },
  {
    parts: ['veil', 'ash'],
    rune: { id: 'void-seal', name: 'Клеймо пустоты', type: 'magic', cost: 3, power: 16, pierce: 35, opening: 8 },
    unlockSector: 4,
  },
  {
    parts: ['sabre', 'needle'],
    rune: { id: 'shellbreaker', name: 'Панциререз', type: 'physical', cost: 3, power: 21, pierce: 45, opening: 5 },
    unlockSector: 4,
  },
  {
    parts: ['frost', 'bark'],
    rune: { id: 'ice-wall', name: 'Ледяная стена', type: 'magic', cost: 4, power: 18, shield: 6, guard: 2 },
    unlockSector: 4,
  },
  {
    parts: ['sunstone', 'prism'],
    rune: { id: 'eclipse', name: 'Затмение', type: 'magic', cost: 4, power: 19, pierce: 45, opening: 12 },
    unlockSector: 4,
  },
  {
    parts: ['glass-dagger', 'scythe'],
    rune: { id: 'glass-scythe', name: 'Осколочная коса', type: 'physical', cost: 4, power: 22, pierce: 15, opening: 14 },
    unlockSector: 7,
  },
  {
    parts: ['spark', 'ember-charm'],
    rune: { id: 'cinderstorm', name: 'Пепельная буря', type: 'magic', cost: 3, power: 17, pierce: 20, opening: 6 },
    unlockSector: 4,
  },
  {
    parts: ['aegis', 'frost'],
    rune: { id: 'glacier-aegis', name: 'Ледяная эгида', type: 'shield', cost: 4, power: 10, shield: 4, guard: 3 },
    unlockSector: 7,
  },
  {
    parts: ['nova', 'sunstone'],
    rune: { id: 'starfire', name: 'Звёздный огонь', type: 'magic', cost: 5, power: 35, opening: 14 },
    unlockSector: 7,
  },
];

const runePool = [...initialRunes, ...rewards];
const runeNames = new Map(runePool.map(rune => [rune.id, rune.name]));
const starterItemIds = new Set([
  ...initialRunes.map(item => item.id), 'shatter', 'rift', 'needle', 'sabre', 'glass-dagger',
  'veil', 'arc', 'ash', 'frost', 'sunstone', 'prism', 'bark', 'amulet', 'quickdraw', 'ember-charm',
]);

function recipeAvailable(recipe, runes, currentSector = state?.tutorialReturn ? 99 : state?.sector ?? 1) {
  const ids = new Set(runes.map(rune => rune.id));
  return currentSector >= (recipe.unlockSector ?? 1) && !ids.has(recipe.rune.id) && recipe.parts.every(part => ids.has(part));
}

function recipeSector() {
  return state.tutorialReturn ? 99 : state.sector + 1;
}

const customRuneMarks = new Map([
  ['quickdraw', '↗'], ['ember-charm', '♨'], ['vanguard', '⚔'], ['rime', '❄'],
  ['wardstone', '◈'], ['stormglass', 'ϟ'], ['dragonlance', '➶'], ['starfall', '✦'],
  ['last-stand', '⬟'], ['dawnsteel', '☼'], ['cinderstorm', '⟴'], ['glacier-aegis', '❖'], ['starfire', '✹'],
]);

function itemUnlockSector(item) {
  return item.unlockSector ?? recipes.find(recipe => recipe.rune.id === item.id)?.unlockSector ?? 1;
}

function itemTier(item) {
  const unlockSector = itemUnlockSector(item);
  return unlockSector >= 7 ? { id: 'late', label: 'Поздний тир', roman: 'III' }
    : unlockSector >= 4 ? { id: 'mid', label: 'Средний тир', roman: 'II' }
      : { id: 'early', label: 'Ранний тир', roman: 'I' };
}

function allOwnedRunes(gear) {
  return [...gear.runes.filter(Boolean), ...gear.backpack];
}

function equippedCount(gear) {
  return gear.runes.filter(Boolean).length;
}

function slotCapacity(sector) {
  return Math.min(MAX_RUNES + Math.floor((sector - 1) / 3), 8);
}

function prepareCamp(gear, incoming, capacity = MAX_RUNES) {
  const runes = Array.from({ length: Math.max(capacity, gear.runes.length) }, (_, index) => gear.runes[index] ?? null);
  return { runes, backpack: incoming ? [...gear.backpack, incoming] : [...gear.backpack], forged: '' };
}

function equipFromBackpack(gear, id, index) {
  const incoming = gear.backpack.find(rune => rune.id === id);
  if (!incoming || !Number.isInteger(index) || index < 0 || index >= gear.runes.length) return gear;
  const runes = [...gear.runes];
  const previous = runes[index];
  runes[index] = incoming;
  const backpack = gear.backpack.filter(rune => rune.id !== id);
  if (previous) backpack.push(previous);
  return { ...gear, runes, backpack };
}

function campRuneAt(gear, location) {
  if (!location) return null;
  return location.zone === 'slot' ? gear.runes[location.index] : gear.backpack.find(rune => rune.id === location.id);
}

function sameLocation(a, b) {
  return a?.zone === b.zone && a.index === b.index && a.id === b.id;
}

function moveCampRune(gear, source, target) {
  const picked = campRuneAt(gear, source);
  if (!picked || sameLocation(source, target)) return gear;
  const runes = [...gear.runes];
  const backpack = [...gear.backpack];
  if (target.zone === 'slot') {
    if (!Number.isInteger(target.index) || target.index < 0 || target.index >= gear.runes.length) return gear;
    if (source.zone === 'pack') return equipFromBackpack(gear, source.id, target.index);
    [runes[source.index], runes[target.index]] = [runes[target.index], picked];
  } else {
    const targetIndex = backpack.findIndex(rune => rune.id === target.id);
    if (source.zone === 'slot') {
      if (targetIndex >= 0) return equipFromBackpack(gear, target.id, source.index);
      runes[source.index] = null;
      backpack.push(picked);
    } else {
      const sourceIndex = backpack.findIndex(rune => rune.id === source.id);
      if (targetIndex >= 0) [backpack[sourceIndex], backpack[targetIndex]] = [backpack[targetIndex], picked];
      else backpack.push(...backpack.splice(sourceIndex, 1));
    }
  }
  return { ...gear, runes, backpack };
}

function forgeInCamp(gear, recipe) {
  const owned = allOwnedRunes(gear);
  if (gear.forged || owned.length <= gear.runes.length || !recipe || !recipeAvailable(recipe, owned, recipeSector())) return gear;
  const consumed = rune => rune && recipe.parts.includes(rune.id);
  const activeSlot = gear.runes.findIndex(consumed);
  const runes = gear.runes.map(rune => consumed(rune) ? null : rune);
  const backpack = gear.backpack.filter(rune => !consumed(rune));
  if (activeSlot < 0) backpack.push(recipe.rune);
  else runes[activeSlot] = recipe.rune;
  return { runes, backpack, forged: recipe.rune.id };
}

const creatures = [
  { name: 'Каменный голем', trait: 'Бронированный', art: 'golem', hp: 32, attack: 4, armor: 75, ward: 0 },
  { name: 'Пепельный призрак', trait: 'Устойчив к магии', art: 'wraith', hp: 38, attack: 6, armor: 0, ward: 75 },
  { name: 'Железный страж', trait: 'Усиление через удар', art: 'sentinel', hp: 44, attack: 8, rage: 5, armor: 20, ward: 25 },
  { name: 'Глубинный провидец', trait: 'Броня и сопротивление магии', art: 'seer', hp: 36, attack: 7, armor: 35, ward: 45 },
  { name: 'Медный жук', trait: 'Панцирь на первый удар', art: 'beetle', hp: 35, attack: 5, armor: 45, ward: 10, plating: 7 },
  { name: 'Моховой великан', trait: 'Лечится после первого удара', art: 'moss', hp: 34, attack: 5, armor: 10, ward: 55, renewal: 8 },
  { name: 'Туманный палач', trait: 'Усиленная первая контратака', art: 'executioner', hp: 32, attack: 5, armor: 30, ward: 30, ambush: 6 },
  { name: 'Угольная гончая', trait: 'Атакует первой, наращивает урон', art: 'hound', hp: 32, attack: 4, armor: 10, ward: 35, ramp: 2, initiative: 1 },
  { name: 'Хрустальный василиск', trait: 'Панцирь и сильная контратака', art: 'basilisk', hp: 33, attack: 5, armor: 53, ward: -10, plating: 5, ambush: 4 },
  { name: 'Склеповый маг', trait: 'Барьер поглощает урон', art: 'crypt-mage', hp: 38, attack: 6, armor: -10, ward: 58, barrier: 14 },
  { name: 'Костяной комендант', trait: 'Контратака через удар', art: 'bone-commander', hp: 41, attack: 14, armor: 30, ward: 24, counterInterval: 2 },
  { name: 'Пещерная химера', trait: 'Опережает героя, лечится и ярится', art: 'chimera', hp: 40, attack: 5, armor: 18, ward: 12, renewal: 9, ramp: 2, initiative: 2 },
  { name: 'Хранитель Разлома', trait: 'Босс · тяжёлая броня и панцирь', art: 'rift-warden', hp: 48, attack: 7, armor: 62, ward: 0, plating: 8, boss: true, unlockSector: 3 },
  { name: 'Пепельная матриарх', trait: 'Босс · усиленная первая контратака', art: 'ash-matriarch', hp: 54, attack: 8, armor: 12, ward: 48, ambush: 7, boss: true, unlockSector: 6 },
  { name: 'Бледный архивариус', trait: 'Босс · магический барьер и уязвимость к оружию', art: 'pale-archivist', hp: 58, attack: 8, armor: -8, ward: 58, barrier: 15, boss: true, unlockSector: 9 },
  { name: 'Разломная химера', trait: 'Босс · атакует первой и восстанавливает здоровье', art: 'rift-chimera', hp: 62, attack: 7, armor: 22, ward: 18, renewal: 7, ramp: 2, initiative: 1, boss: true, unlockSector: 12 },
];

const tutorialEnemy = {
  ...creatures.find(enemy => enemy.art === 'golem'),
  hp: 42, attack: 7, plating: 4,
};
const tutorialItems = ['heavy', 'spark', 'needle', 'seal'].map(id => runePool.find(item => item.id === id));
const tutorialSteps = [
  { id: 'route', phase: 'prepare', target: '.route', title: 'Маршрут секции', text: 'В походе в каждой секции три встречи. Здесь один пробный противник. По карточке в маршруте можно открыть его характеристики.' },
  { id: 'health', phase: 'prepare', target: '.hero-health', title: 'Здоровье героя', text: 'Здоровье расходуется от контратак и переносится в следующий бой. Часть здоровья восстанавливается в лагере.' },
  { id: 'charge', phase: 'prepare', target: '.hero-charge', title: 'Запас заряда', text: 'Предметы тратят заряд. В походе запас общий на всю секцию, а в пробном бою у тебя 5 заряда на одну встречу.' },
  { id: 'attributes', phase: 'prepare', target: '.hero-details', title: 'Характеристики и бонусы', text: 'Сила даёт здоровье и защиту, Ловкость усиливает физический урон, Интеллект усиливает магический. Итоговые боевые показатели видны ниже.' },
  { id: 'inventory', phase: 'prepare', target: '.player-backpack', title: 'Рюкзак', text: 'Здесь можно посмотреть боевые слоты и запасные предметы. Менять комплект можно в лагере.' },
  { id: 'enemy', phase: 'prepare', target: '.enemy-visual', title: 'Текущий противник', text: 'На карточке указан соперник этой встречи. По портрету и названию можно узнать его в маршруте.' },
  { id: 'resistance', phase: 'prepare', target: '.enemy-stats', title: 'Характеристики врага', text: 'Здоровье показывает, сколько урона нужно нанести, а контратака показывает ответный удар врага. У голема 75% брони и 0% сопротивления магии.' },
  { id: 'enemy-effects', phase: 'prepare', target: '.enemy-rules', title: 'Особенности врага', text: 'Здесь показаны особые эффекты. Панцирь учебного голема поглощает 4 урона от твоего первого удара. У других врагов могут быть барьер, лечение или усиленные контратаки.' },
  { id: 'items', phase: 'prepare', target: '.loadout', title: 'Предметы на бой', text: 'Выбери один или два предмета. Молния обозначает стоимость. Сравни «Тяжёлый удар» с «Искрой». Стрелка на карточке показывает, сколько урона останется после защиты голема.', requiresSelection: true },
  { id: 'forecast', phase: 'prepare', target: '.forecast', title: 'Прогноз боя', text: 'Игра складывает урон героя и предметов с учётом защиты и округляет вниз. Панцирь голема поглощает ещё 4 единицы первого удара. Сравни потери HP у разных наборов.' },
  { id: 'search', phase: 'prepare', target: '.methods section:first-child', title: 'Ветви и границы', text: 'Для каждого предмета есть две ветви — взять его или пропустить. Нажимай «Шаг» и следи, как поиск отсекает слишком дорогие и заведомо худшие варианты.', tab: 'methods' },
  { id: 'bellman', phase: 'prepare', target: '.methods section:last-child', title: 'План Беллмана', text: 'На последнем враге достаточно сравнить итоги боя. На предыдущих нужно учесть, что останется дальше. Открой «Разбор секции», чтобы проверить это на трёх врагах. Пробный бой сохранится.', tab: 'methods' },
  { id: 'fight', phase: 'prepare', target: '.battle-button', title: 'Начало боя', text: 'Проверь свой набор и нажми «Начать бой». Большинство врагов ждут атаки героя, но быстрые могут ударить первыми. Ловкость и Стальной наруч помогают перехватить инициативу. Использованные предметы больше не доступны в этой секции.', wait: true },
  { id: 'replay', phase: 'result', target: '[data-replay]', title: 'Ход боя', text: 'Здесь видны атаки, контратаки, потери здоровья и сработавшие эффекты. Кнопка «Повтор боя» запускает воспроизведение ещё раз.' },
  { id: 'summary', phase: 'result', target: '.battle-numbers', title: 'Итог боя', text: 'Под записью боя указаны потери здоровья и потраченный заряд. Дальше можно попробовать другой набор или посмотреть, что происходит после секции.', nextLabel: 'К наградам' },
  { id: 'stat-reward', phase: 'stat', target: '.reward-stats', title: 'Улучшение героя', text: 'В походе лагерь открывается только после трёх побед. Здесь можно посмотреть пример наград при любом исходе. Выбери улучшение для следующей секции.', wait: true },
  { id: 'item-reward', phase: 'offer', target: '.reward-offers', title: 'Предмет в награду', text: 'Выбери один предмет. Он попадёт в рюкзак, а все показанные варианты исчезнут из пула наград этого похода.', wait: true },
  { id: 'slots', phase: 'camp', target: '.inventory-equipped', title: 'Шесть боевых слотов', text: 'В следующий бой можно взять предметы из этих слотов. Перетащи карточку в другой слот или выбери её и нажми место назначения.', campMode: 'equipment' },
  { id: 'pack', phase: 'camp', target: '.inventory-pack-zone', title: 'Предметы в рюкзаке', text: 'Запасные предметы остаются здесь. Попробуй перетащить награду в боевой слот: прежний предмет переместится в рюкзак.', campMode: 'equipment' },
  { id: 'forge', phase: 'camp', target: '#camp-forge-panel', title: 'Кузница', text: 'За секцию можно собрать один предмет из двух компонентов. Линии показывают, из чего получается результат. Попробуй собрать доступный рецепт.', campMode: 'forge' },
  { id: 'descend', phase: 'camp', target: '.camp-finish', title: 'Переход к следующей секции', text: 'Заполни все шесть слотов. В походе эта кнопка открывает следующую секцию и восстанавливает заряд. Сейчас она завершит обучение.', campMode: 'equipment', wait: true },
];

const attributes = [
  { id: 'strength', name: 'Сила' },
  { id: 'agility', name: 'Ловкость' },
  { id: 'intellect', name: 'Интеллект' },
];

const app = document.querySelector('#app');
const tutorialTab = document.querySelector('#tutorial-open');
const runControls = document.querySelectorAll('[data-run-control]');
const glossary = document.querySelector('#glossary');
const help = document.querySelector('#help');
const enemyInfo = document.querySelector('#enemy-info');
const forgeBook = document.querySelector('#forge-book');
const backpackDialog = document.querySelector('#backpack-dialog');
const damageType = { physical: 'Физический', magic: 'Магический' };
const spriteSheets = {
  strike: [
    'heavy', 'lance', 'shatter', 'scythe', 'rift', 'needle', 'forge', 'spark',
    'echo', 'nova', 'veil', 'arc', 'ash', 'strike', 'pierce', 'hero',
  ],
  ward: [
    'seal', 'stance', 'aegis', 'mail', 'amulet', 'bastion', 'crusher', 'thunder',
    'ambush', 'echo-ward', 'iron-guard', 'void-seal', 'plating', 'renewal', 'stun', 'rage',
  ],
  relics: [
    'sabre', 'glass-dagger', 'frost', 'sunstone', 'bark', 'prism', 'mirror', 'hourglass',
    'shellbreaker', 'ice-wall', 'eclipse', 'glass-scythe',
  ],
  stats: [
    'health', 'charge', 'strength', 'agility', 'intellect', 'physical-damage', 'magic-damage', 'healing',
    'guard', 'shield', 'armor', 'magic-resistance', 'armor-penetration', 'magic-penetration', 'opening', 'counter',
  ],
  statuses: ['alternate-counter', 'first-counter', 'barrier', 'block'],
};
const sprites = new Map(Object.entries(spriteSheets).flatMap(([sheet, ids]) => {
  const columns = sheet === 'statuses' ? 2 : 4;
  const step = 100 / (columns - 1);
  return ids.map((id, index) => [id, { sheet, x: (index % columns) * step, y: Math.floor(index / columns) * step }]);
}));
const effectNames = {
  strike: 'Удар героя', counter: 'Контратака', opening: 'Первый удар',
  'armor-penetration': 'Пробитие брони', 'magic-penetration': 'Магическое пробитие',
  plating: 'Панцирь', barrier: 'Барьер', renewal: 'Регенерация', stun: 'Оглушение', rage: 'Ярость', block: 'Поглощение урона',
  'alternate-counter': 'Усиление через удар', 'first-counter': 'Усиленная первая контратака',
};
const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
let state;
let frontScreen = 'title';
let planCache;
let searchCache;
let replayTimer;
let replayPlaying = false;
let campPointer;
let dropHighlight;
let suppressCampClick = false;
let glossarySection = 'items';

function sprite(id, size = '') {
  if (customRuneMarks.has(id)) return `<span class="sprite sprite-custom sprite-custom-${id} ${size}" aria-hidden="true">${customRuneMarks.get(id)}</span>`;
  const image = sprites.get(id);
  return `<span class="sprite sprite-${image.sheet} ${size}" aria-hidden="true" style="--sprite-x:${image.x}%;--sprite-y:${image.y}%"></span>`;
}

function chip(icon, label, description = label) {
  return `<span class="effect-chip" title="${description}">${sprite(icon)}<span>${label}</span></span>`;
}

function chargeAmount(amount) {
  return `<span class="charge-value" title="Заряд">${sprite('charge')}<span>${amount}</span></span>`;
}

function seedNumber() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

function shuffled(items, seed) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    seed = (seed + 0x9e3779b9) >>> 0;
    let word = Math.imul(seed ^ (seed >>> 16), 0x21f0aaad);
    word = Math.imul(word ^ (word >>> 15), 0x735a2d97);
    const target = ((word ^ (word >>> 15)) >>> 0) % (index + 1);
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

function sectorEnemies(sector, seed) {
  const encounterCount = Math.min(3 + Math.floor((sector - 1) / 3), 5);
  const unlockedCreatures = sector < 4 ? 6 : sector < 7 ? 9 : 12;
  const roster = shuffled(creatures.filter(enemy => !enemy.boss && (enemy.unlockSector ?? 1) <= sector).slice(0, unlockedCreatures), seed ^ Math.imul(sector, 0x85ebca6b)).slice(0, encounterCount);
  const boss = creatures.find(enemy => enemy.boss && enemy.unlockSector === sector);
  if (boss) roster[roster.length - 1] = boss;
  return roster.map(enemy => ({ ...enemy, hp: enemy.hp + (sector - 1) * 6, attack: enemy.attack + (sector - 1) }));
}

function starterChoices(seed) {
  const candidates = shuffled(runePool.filter(item => starterItemIds.has(item.id)), seed ^ 0x49eed123);
  const physical = candidates.filter(item => item.type === 'physical').slice(0, 3);
  const magic = candidates.filter(item => item.type === 'magic').slice(0, 3);
  const defense = candidates.filter(item => !damageType[item.type]).slice(0, 3);
  const chosen = new Set([...physical, ...magic, ...defense]);
  chosen.add(candidates.find(item => !chosen.has(item)));
  return candidates.filter(item => chosen.has(item));
}

function targetWinRate(sector) {
  return Math.max(0.02, INITIAL_WIN_RATE - (sector - 1) * 0.006);
}

function scaleThreat(enemy, threat) {
  // Keep the roster and its resistances constant while tuning the numbers of its attacks.
  const scaled = value => Math.round(value * threat / 100);
  return {
    ...enemy, hp: Math.max(1, scaled(enemy.hp)), attack: Math.max(1, scaled(enemy.attack)),
    rage: scaled(enemy.rage ?? 0), plating: scaled(enemy.plating ?? 0), renewal: scaled(enemy.renewal ?? 0),
    ambush: scaled(enemy.ambush ?? 0), ramp: scaled(enemy.ramp ?? 0), barrier: scaled(enemy.barrier ?? 0),
  };
}

function passesBalance(plan, minimum = INITIAL_WIN_RATE) {
  const openings = plan.openings.filter(option => option.completions > 0);
  if (openings.length < 2 || plan.winningRoutes < plan.totalRoutes * minimum) return false;
  const sharedRune = openings[0].runes.some(rune => openings.every(option => option.runes.includes(rune)));
  return !sharedRune;
}

function prepareEncounter(raw, heroStats, runes, health, energy, minimum = INITIAL_WIN_RATE) {
  const inspectThreat = threat => {
    const enemies = threat === 100 ? raw : raw.map(enemy => scaleThreat(enemy, threat));
    const plan = solveRoute({ hero: heroStats, enemies, runes, health, energy, countRoutes: true });
    return { enemies, threat, plan, qualified: passesBalance(plan, minimum) };
  };

  const full = inspectThreat(100);
  // Increasing threat can only remove winning allocations.
  let feasible = full.qualified ? full : inspectThreat(0);
  let infeasible = 100;
  if (full.qualified) {
    let high = inspectThreat(125);
    while (high.qualified) {
      feasible = high;
      high = inspectThreat(Math.ceil(high.threat * 1.3));
    }
    infeasible = high.threat;
  }
  while (infeasible - feasible.threat > 1) {
    const next = inspectThreat(Math.floor((feasible.threat + infeasible) / 2));
    if (next.qualified) feasible = next;
    else infeasible = next.threat;
  }
  return feasible;
}

function prepareSector() {
  state.room = 0;
  state.spent.clear();
  const raw = sectorEnemies(state.sector, state.seed);
  const encounter = prepareEncounter(raw, hero(), state.runes, state.health, state.energy, targetWinRate(state.sector));
  state.enemies = encounter.enemies;
  state.threat = encounter.threat;
  state.sectorLog = {
    hero: hero(), health: state.health, energy: state.energy,
    runes: state.runes, enemies: state.enemies, steps: [],
  };
  prepareRoom();
  planCache = encounter.plan;
}

function newRunState(seed) {
  return {
    seed, sector: 1, room: 0, cleared: 0, health: 28, energy: 12, maxEnergy: 12, runes: [],
    stats: { strength: 1, agility: 1, intellect: 1 }, enemies: [], selected: new Set(), spent: new Set(), backpack: [],
    screen: 'draft', draftChoices: starterChoices(seed), draftSelection: new Set(), seenDrops: new Set(),
    tab: 'forecast', limit: 6, traceStep: 0, planMask: null, last: null, statPick: '', runePick: '',
    offers: [], rewardStep: 1, camp: null, campMode: 'equipment', campSelection: null,
  };
}

function reset(seed = seedNumber()) {
  state = newRunState(seed);
}

function startRun() {
  if (state.screen !== 'draft' || state.draftSelection.size !== MAX_RUNES) return;
  state.runes = state.draftChoices.filter(item => state.draftSelection.has(item.id));
  if (state.runes.length === MAX_RUNES) {
    state.runes.forEach(item => state.seenDrops.add(item.id));
    prepareSector();
  }
}

function startTutorial() {
  if (state.tutorialReturn) return;
  state = {
    ...newRunState(state.seed), tutorialReturn: state, tutorialReturnScreen: frontScreen,
    enemies: [tutorialEnemy], runes: tutorialItems,
    maxEnergy: 5, energy: 5,
  };
  frontScreen = null;
  prepareRoom();
  setTutorialStep('route');
}

function leaveTutorial() {
  if (!state.tutorialReturn) return;
  frontScreen = state.tutorialReturnScreen;
  state = state.tutorialReturn;
  planCache = null;
  searchCache = null;
}

function currentTutorialStep() {
  return tutorialSteps[state.tutorialIndex];
}

function setTutorialStep(id) {
  const index = tutorialSteps.findIndex(step => step.id === id);
  const step = tutorialSteps[index];
  state.tutorialIndex = index;
  state.tab = step.tab ?? 'forecast';
  if (step.campMode && state.campMode !== step.campMode) {
    state.campMode = step.campMode;
    state.campSelection = null;
  }
}

function tutorialNext() {
  const step = currentTutorialStep();
  if (!step || step.wait || (step.requiresSelection && !state.selected.size)) return;
  if (step.id === 'summary') {
    state.screen = 'reward';
    state.rewardStep = 1;
    if (!state.last.won) state.health = hero().maxHp;
    state.runes = [...tutorialItems, ...runePool.filter(item => ['lance', 'echo'].includes(item.id))];
    state.offers = runePool.filter(item => ['rift', 'bark', 'frost'].includes(item.id));
  }
  setTutorialStep(tutorialSteps[state.tutorialIndex + 1].id);
}

function tutorialBack() {
  const previous = tutorialSteps[state.tutorialIndex - 1];
  if (previous?.phase === currentTutorialStep().phase) setTutorialStep(previous.id);
}

function hero(stats = state.stats) {
  const strength = stats.strength - 1;
  const agility = stats.agility - 1;
  return {
    maxHp: 28 + strength * 6,
    recovery: 10 + strength * 2,
    guard: Math.floor(strength / 2),
    physical: 8 + agility * 3,
    pierce: Math.min(27, agility * 3),
    magic: 6 + (stats.intellect - 1) * 3,
    magicPierce: Math.min(20, (stats.intellect - 1) * 2),
    initiative: agility,
  };
}

function upgradeBonuses(id) {
  const now = hero();
  const next = hero({ ...state.stats, [id]: state.stats[id] + 1 });
  if (id === 'strength') {
    return [
      ['health', 'Макс. HP +' + (next.maxHp - now.maxHp)],
      ['healing', 'Лечение +' + (next.recovery - now.recovery)],
      ['guard', next.guard > now.guard ? 'Снижение урона +1' : 'Защита +1 при следующем улучшении Силы'],
    ];
  }
  const physical = id === 'agility';
  const bonus = physical ? next.pierce - now.pierce : next.magicPierce - now.magicPierce;
  return [
    physical ? ['physical-damage', 'Физический урон +' + (next.physical - now.physical)]
      : ['magic-damage', 'Магический урон +' + (next.magic - now.magic)],
    [physical ? 'armor-penetration' : 'magic-penetration',
      (physical ? 'Пробитие брони' : 'Магическое пробитие') + (bonus ? ' +' + bonus + ' п. п.' : ' на пределе')],
  ];
}

function currentEnemy() {
  return state.enemies[state.room];
}

function selection() {
  return state.runes.filter(rune => state.selected.has(rune.id));
}

function loadoutCost(runes) {
  return runes.reduce((total, rune) => total + rune.cost, 0);
}

function availableRunes() {
  return state.runes.filter(rune => !state.spent.has(rune.id));
}

function currentPlan() {
  if (!planCache) {
    planCache = solveRoute({
      hero: hero(), enemies: state.enemies.slice(state.room), runes: availableRunes(),
      health: state.health, energy: state.energy, countRoutes: true,
    });
  }
  return planCache;
}

function currentSearch() {
  if (!searchCache) searchCache = solveLoadout(availableRunes(), hero(), currentEnemy(), state.limit, false, true);
  return searchCache;
}

function meter(value, max, theme) {
  return `<div class="meter ${theme}" aria-hidden="true"><span style="width:${100 * value / max}%"></span></div>`;
}

function heroPanel() {
  const { maxHp, physical, magic, guard, pierce, magicPierce, recovery, initiative } = hero();
  const health = replayPlaying ? state.last.replay.startHeroHp : state.health;
  return `<aside class="panel hero-panel" aria-label="Герой">
    <div class="panel-pad">
      <div class="hero-emblem" aria-hidden="true">${sprite('hero')}</div>
      <h2>Искатель</h2>
      <div class="resource hero-health">
        <div><span class="stat-label">${sprite('health')}Здоровье</span><strong>${health} <small>/ ${maxHp}</small></strong></div>
        ${meter(health, maxHp, 'health-meter')}
      </div>
      <div class="resource hero-charge">
        <div><span class="stat-label">${sprite('charge')}${state.tutorialReturn ? 'Заряд на бой' : 'Заряд секции'}</span><strong>${state.energy} <small>/ ${state.maxEnergy}</small></strong></div>
        ${meter(state.energy, state.maxEnergy, 'energy-meter')}
      </div>
      <button class="button outline player-backpack" type="button" data-action="open-backpack" ${state.screen === 'reward' && state.rewardStep === 3 ? '' : 'aria-haspopup="dialog"'}>${recipeLocationIcon('backpack')} Рюкзак</button>
    </div>
    <div class="panel-pad hero-details">
      <h3>Характеристики</h3>
      <dl>
        ${attributes.map(attribute => `<div><dt>${sprite(attribute.id)}${attribute.name}</dt><dd>${state.stats[attribute.id]}</dd></div>`).join('')}
      </dl>
      <h3 class="bonus-title">Боевые показатели</h3>
      <dl class="hero-bonuses">
        ${[
          ['physical-damage', 'Физический урон', physical], ['magic-damage', 'Магический урон', magic],
          ['healing', 'Лечение в лагере', recovery + ' HP'], ['guard', 'Снижение урона', guard + ' HP', 'За каждую полученную контратаку'],
          ['agility', 'Инициатива героя', initiative, 'Ловкость повышает инициативу. Стальной наруч также даёт инициативу в выбранном бою.'],
          ['armor-penetration', 'Пробитие брони', pierce + '%', 'Сочетается с пробитием предметов с убывающей отдачей'],
          ['magic-penetration', 'Магическое пробитие', magicPierce + '%', 'Сочетается с пробитием предметов с убывающей отдачей'],
        ].map(([icon, label, value, hint = label]) => `<div title="${hint}"><dt>${sprite(icon)}${label}</dt><dd>${value}</dd></div>`).join('')}
      </dl>
    </div>
  </aside>`;
}

function routeBar() {
  return `<ol class="route" aria-label="Маршрут секции">${state.enemies.map((enemy, index) => {
    const done = index < state.room || (index === state.room && !replayPlaying && state.last?.won);
    const current = index === state.room && state.screen !== 'reward';
    const stage = done ? 'done' : current ? 'current' : 'queued';
    return `<li class="${stage}" ${current ? 'aria-current="step"' : ''}><button type="button" class="route-button" data-action="inspect" data-value="${index}" aria-haspopup="dialog">
      <span class="route-icon creature-art ${enemy.art}" aria-hidden="true">${done ? '<span>✓</span>' : ''}</span>
      <span><strong>${enemy.name}</strong><small>${done ? 'Побеждён' : enemy.trait}</small></span>
    </button></li>`;
  }).join('')}</ol>`;
}

function resistanceStat(enemy, type, chosen, stats) {
  const physical = type === 'physical';
  const base = physical ? enemy.armor : enemy.ward;
  const basePierce = physical ? stats?.pierce : stats?.magicPierce;
  const piercingItems = chosen.filter(item => item.type === type && item.pierce);
  const shared = combinedPiercing(basePierce, chosen, type);
  const sources = shared === undefined ? [] : [[
    [...(basePierce ? ['Базовое пробитие'] : []), ...piercingItems.map(item => item.name)].join(' + '),
    shared,
    Number(Boolean(basePierce)) + piercingItems.length > 1,
  ]];
  const format = value => (value < 0 ? '−' : '') + number.format(Math.abs(value)) + '%';
  const changes = sources.map(([label, piercing, paired]) => {
    const adjusted = effectiveResistance(base, piercing);
    return `<li><span>${label}</span>${paired ? `<span title="Базовое и предметное пробитие складываются с убывающей полезностью и применяются ко всему урону этого типа.">Вместе пробивают ${format(piercing)}</span>` : ''}<strong class="${adjusted < 0 ? 'good' : ''}">${format(base)} → ${format(adjusted)}</strong></li>`;
  }).join('');
  return `<div class="resistance-stat"><dt class="stat-label">${sprite(physical ? 'armor' : 'magic-resistance')}${physical ? 'Броня' : 'Сопротивление магии'}</dt>
    <dd class="${base < 0 ? 'good' : physical ? 'warm' : 'cool'}">${format(base)}${changes ? `<ul class="resistance-effects">${changes}</ul>` : ''}</dd></div>`;
}

function enemyAbilities(enemy) {
  const rules = [];
  if (enemy.rage) rules.push(['alternate-counter', `Усиление через удар +${enemy.rage}`, `Каждая вторая контратака наносит ещё ${enemy.rage} HP урона`]);
  if (enemy.plating) rules.push(['plating', `Панцирь ${enemy.plating}`, `Панцирь поглощает ${enemy.plating} HP урона от первого удара героя`]);
  if (enemy.barrier) rules.push(['barrier', `Барьер ${enemy.barrier}`, `Барьер поглощает суммарно до ${enemy.barrier} HP урона`]);
  if (enemy.renewal) rules.push(['renewal', `Регенерация +${enemy.renewal}`, `После первого пережитого удара восстанавливает до ${enemy.renewal} HP`]);
  if (enemy.ambush) rules.push(['first-counter', `Первая контратака +${enemy.ambush}`, `Первая контратака наносит ещё ${enemy.ambush} HP урона`]);
  if (enemy.initiative) rules.push(['agility', 'Атакует первой', `Инициатива врага ${enemy.initiative}. Ловкость героя и «Стальной наруч» повышают инициативу героя`]);
  if (enemy.ramp) rules.push(['rage', `Ярость +${enemy.ramp}`, `Каждая контратака сильнее предыдущей на ${enemy.ramp} HP`]);
  if (enemy.counterInterval === 2) rules.push(['counter', 'Контратака через удар', 'Монстр контратакует после каждого второго удара героя']);
  return rules;
}

function enemyStats(enemy, chosen = [], stats, showAbilities = true) {
  const rules = showAbilities ? enemyAbilities(enemy) : [];
  return `<dl class="enemy-stats">
    <div><dt class="stat-label">${sprite('health')}Здоровье</dt><dd>${enemy.hp} HP</dd></div>
    <div><dt class="stat-label">${sprite('counter')}Контратака</dt><dd>${enemy.attack} HP</dd></div>
    ${resistanceStat(enemy, 'physical', chosen, stats)}${resistanceStat(enemy, 'magic', chosen, stats)}
  </dl>${rules.length ? `<div class="effect-row enemy-rules">${rules.map(args => chip(...args)).join('')}</div>` : ''}`;
}

function enemyPanel(enemy) {
  return `<section class="panel enemy-panel">
    <div class="enemy-visual creature-art ${enemy.art}">
      <div class="enemy-painting" aria-hidden="true"></div>
      <div class="enemy-title">${state.tutorialReturn ? '' : `<p>${enemy.boss ? 'Босс · ' : ''}Бой ${state.room + 1} из ${state.enemies.length}</p>`}<h2>${enemy.name}</h2></div>
    </div>
    ${state.tutorialReturn ? enemyStats(enemy, selection(), hero()) : enemyStats(enemy)}
  </section>`;
}

function runeDetail(rune, enemy, sharedPiercing) {
  if (rune.type === 'shield') return `Щит поглощает до ${rune.power} HP от первой полученной контратаки`;
  if (rune.type === 'guard') return `Снижает урон каждой контратаки на ${rune.power} HP`;
  const damage = enemy ? rune.power + ' → ' + number.format(runeDamage(rune, enemy, rune.power, sharedPiercing) / 100) : rune.power;
  return `${damageType[rune.type]} урон ${damage}`;
}

function runeTraitDetails(rune, enemy, sharedPiercing) {
  const traits = [];
  if (rune.pierce) {
    const physical = rune.type === 'physical';
    traits.push([physical ? 'armor-penetration' : 'magic-penetration', `${physical ? 'Пробитие брони' : 'Магическое пробитие'} ${rune.pierce}%`,
      sharedPiercing !== undefined
        ? `С учётом базового и выбранных источников общее пробитие составляет ${number.format(sharedPiercing)}%`
        : `Снижает ${physical ? 'броню' : 'сопротивление магии'} врага для всего ${physical ? 'физического' : 'магического'} урона. Несколько источников пробития складываются с убывающей отдачей.`]);
  }
  if (rune.opening) {
    const opening = enemy ? number.format(runeDamage(rune, enemy, rune.opening, sharedPiercing) / 100) : rune.opening;
    traits.push(['opening', `Первый удар +${opening}`, `Первый удар наносит на ${opening} больше урона`]);
  }
  if (rune.stun) traits.push(['stun', 'Оглушение', 'Отменяет первую контратаку']);
  if (rune.shield) traits.push(['shield', `Щит ${rune.shield}`, `Щит до ${rune.shield} HP от первой полученной контратаки`]);
  if (rune.guard) traits.push(['guard', `Снижение урона ${rune.guard}`, `Снижает урон каждой контратаки на ${rune.guard} HP`]);
  if (rune.initiative) traits.push(['agility', `Инициатива +${rune.initiative}`, 'Повышает инициативу героя и может позволить ударить раньше быстрой гончей']);
  if (rune.slotCost > 1) traits.push(['slot-cost', `Занимает ${rune.slotCost} боевых места`, 'Кузнечный молот занимает весь слот боя, поэтому его нельзя сочетать со вторым предметом']);
  return traits;
}

function runeTraits(rune, enemy, sharedPiercing) {
  return runeTraitDetails(rune, enemy, sharedPiercing).map(args => args[0] === 'slot-cost'
    ? `<span class="effect-chip slot-cost-chip" title="${args[2]}"><span aria-hidden="true">▣×${rune.slotCost}</span><span>${args[1]}</span></span>`
    : chip(...args)).join('');
}

function runePrimary(rune, enemy, sharedPiercing) {
  const description = runeDetail(rune, enemy, sharedPiercing);
  if (rune.type === 'shield') return chip('shield', `Щит ${rune.power}`, description);
  if (rune.type === 'guard') return chip('guard', `Снижение урона ${rune.power}`, description);
  const damage = enemy ? rune.power + ' → ' + number.format(runeDamage(rune, enemy, rune.power, sharedPiercing) / 100) : rune.power;
  return chip(rune.type === 'physical' ? 'physical-damage' : 'magic-damage', `${damage} ${rune.type === 'physical' ? 'физ.' : 'маг.'}`, description);
}

function glossaryEffects(effects) {
  if (!effects.length) return '';
  return `<ul class="glossary-effects">${effects.map(([icon, label, description]) =>
    `<li>${icon === 'slot-cost' ? `<span class="effect-chip slot-cost-chip">▣×2 ${label}</span>` : chip(icon, label)}<span>${description}</span></li>`
  ).join('')}</ul>`;
}

function glossaryItem(item) {
  const recipe = recipes.find(entry => entry.rune.id === item.id);
  const products = recipes.filter(entry => entry.parts.includes(item.id));
  const tier = itemTier(item);
  const unlockSector = itemUnlockSector(item);
  const source = `${recipe ? 'Кузница' : starterItemIds.has(item.id) ? 'Стартовая подборка или награда' : 'Награда за секцию'} · ${tier.label}, доступен ${unlockSector === 1 ? 'с начала похода' : `перед секцией ${unlockSector}`}`;
  return `<article class="glossary-card" data-glossary-id="${item.id}">
    <header class="glossary-card-header">${sprite(item.id, 'glossary-art')}<div><h3>${item.name}</h3><p class="muted">${source}</p></div><span class="rune-cost">${chargeAmount(item.cost)}</span></header>
    <p class="effect-row">${runePrimary(item)}${damageType[item.type] ? '' : `<span class="muted">${runeDetail(item)}</span>`}</p>
    ${glossaryEffects(runeTraitDetails(item))}
    ${recipe ? `<div class="glossary-recipe"><strong>Компоненты</strong><ul>${recipe.parts.map(id => `<li>${sprite(id)}${runeNames.get(id)}</li>`).join('')}</ul></div>` : ''}
    ${products.length ? `<p class="muted glossary-uses"><strong>В рецептах</strong> ${products.map(entry => entry.rune.name).join(', ')}</p>` : ''}
  </article>`;
}

function glossaryMonster(enemy) {
  return `<article class="glossary-card glossary-monster" data-glossary-id="${enemy.art}">
    <header class="glossary-card-header"><span class="glossary-portrait creature-art ${enemy.art}" aria-hidden="true"></span><div><h3>${enemy.name}</h3><p class="muted">${enemy.trait}</p></div></header>
    ${enemyStats(enemy, [], undefined, false)}
    ${glossaryEffects(enemyAbilities(enemy))}
  </article>`;
}

function glossaryEntries(section, query = '') {
  const normalize = value => value.toLocaleLowerCase('ru').replaceAll('ё', 'е');
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  const monsters = section === 'monsters';
  const entries = monsters ? creatures : [...runePool, ...recipes.map(entry => entry.rune)];
  return entries.filter(entry => {
    if (!terms.length) return true;
    const text = monsters
      ? [entry.name, entry.trait, 'здоровье броня контратака сопротивление магии', ...enemyAbilities(entry).map(([, label]) => label)]
      : [entry.name, runeDetail(entry), ...runeTraitDetails(entry).map(([, label]) => label),
        ...recipes.filter(recipe => recipe.rune.id === entry.id).flatMap(recipe => recipe.parts.map(id => runeNames.get(id))),
        ...recipes.filter(recipe => recipe.parts.includes(entry.id)).map(recipe => recipe.rune.name)];
    const haystack = normalize(text.join(' '));
    return terms.every(term => haystack.includes(term));
  });
}

function renderGlossary() {
  const search = glossary.querySelector('#glossary-search');
  const result = glossaryEntries(glossarySection, search.value);
  const panel = glossary.querySelector('#glossary-' + glossarySection);
  const monsters = glossarySection === 'monsters';
  panel.innerHTML = result.length ? result.map(monsters ? glossaryMonster : glossaryItem).join('')
    : '<p class="muted glossary-empty">Ничего не найдено. Попробуй другое название или эффект.</p>';
  const count = search.value.trim() ? 'Найдено ' + result.length : (monsters ? 'Всего монстров ' : 'Всего предметов ') + result.length;
  glossary.querySelector('#glossary-count').textContent = monsters ? count + ' (базовые характеристики первой секции)' : count;
}

function selectGlossarySection(section, moveFocus = false) {
  glossarySection = section;
  for (const tab of glossary.querySelectorAll('[data-section]')) {
    const selected = tab.dataset.section === section;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    glossary.querySelector('#' + tab.getAttribute('aria-controls')).hidden = !selected;
    if (selected && moveFocus) tab.focus();
  }
  glossary.scrollTop = 0;
  renderGlossary();
}

function runeCard(rune, { active, disabled = false, spent = false, assigned = 0, action, enemy, sharedPiercing }) {
  const fused = recipes.some(recipe => recipe.rune.id === rune.id);
  const tier = itemTier(rune);
  return `<button class="rune ${rune.type}${spent ? ' spent' : ''}" type="button" data-action="${action}" data-value="${rune.id}" aria-pressed="${active}" ${disabled ? 'disabled' : ''}>
    <span class="rune-top">${sprite(rune.id, 'rune-art')}<span class="rune-meta"><span class="rune-cost">${chargeAmount(rune.cost)}</span><span class="rune-tier rune-tier-${tier.id}" title="${tier.label}">${tier.roman}</span>${fused ? '<span class="rune-combo">Комбо</span>' : ''}</span></span>
    <strong>${rune.name}</strong>${rune.slotCost > 1 ? `<small class="rune-slot-cost">Занимает ${rune.slotCost} места</small>` : ''}
    ${assigned ? `<small>В бою ${assigned}</small>` : spent ? '<small>Использован</small>' : `<span class="effect-row rune-effects">${runePrimary(rune, enemy, sharedPiercing)}${runeTraits(rune, enemy, sharedPiercing)}</span>`}
  </button>`;
}

function runePanel(enemy) {
  const chosen = selection();
  const cost = loadoutCost(chosen);
  const stats = enemy ? hero() : null;
  const cards = state.runes.map(rune => {
    const active = state.selected.has(rune.id);
    const spent = state.spent.has(rune.id);
    const unavailable = cost + rune.cost > state.energy || loadoutSlots(chosen) + loadoutSlots([rune]) > RUNE_SLOTS;
    let sharedPiercing;
    if (stats && damageType[rune.type]) {
      const preview = active ? chosen : loadoutSlots(chosen) + loadoutSlots([rune]) <= RUNE_SLOTS ? [...chosen, rune] : [rune];
      const basePierce = rune.type === 'physical' ? stats.pierce : stats.magicPierce;
      sharedPiercing = combinedPiercing(basePierce, preview, rune.type);
    }
    return runeCard(rune, {
      active, spent, action: 'rune', enemy, sharedPiercing,
      disabled: spent || (!active && unavailable),
    });
  }).join('');
  return `<section class="panel panel-pad loadout${state.tutorialReturn ? ' tutorial-loadout' : ''}">
    <div class="section-heading"><h2>Предметы на бой</h2><span class="charge-spend">${chargeAmount(cost + ' / ' + state.energy + ' заряда')}</span></div>
    <p class="loadout-rule"><span>${loadoutSlots(chosen) === RUNE_SLOTS ? 'Сними предмет, чтобы выбрать другой' : 'Предметы занимают боевые места по указанной стоимости'}</span><strong>Занято ${loadoutSlots(chosen)} / ${RUNE_SLOTS} мест</strong></p>
    <div class="rune-grid">${cards}</div>
    ${state.tutorialReturn ? '' : battleButton()}
  </section>`;
}

function titleScreen() {
  const hasProgress = state.screen !== 'draft' || state.draftSelection.size > 0;
  return `<section class="title-screen" aria-labelledby="game-title">
    <img class="title-cover" src="./title-cover.jpg" width="1672" height="941" alt="Искатель с фонарём, Каменный голем и Пепельный призрак" fetchpriority="high">
    <div class="title-copy">
      <div class="title-ornament" aria-hidden="true">✷</div>
      <h1 id="game-title" tabindex="-1">Предел <span>глубины</span></h1>
      <p>Собери снаряжение и спустись в подземелье, где каждый ход на счету</p>
      <div class="title-actions">
        <button class="button primary" type="button" data-action="open-run">${hasProgress ? 'Продолжить поход' : 'Начать поход'}<span aria-hidden="true">↓</span></button>
        <button class="button outline" type="button" data-action="open-knowledge">Кладовая знаний<span aria-hidden="true">↗</span></button>
      </div>
    </div>
  </section>`;
}

function knowledgeScreen() {
  const entries = [
    { icon: 'hero', title: 'Обучение', description: 'Пробный бой, разбор двух планов и самостоятельная секция.', control: 'data-action="start-tutorial"' },
    { icon: 'forge', title: 'Кузница', description: 'Рецепты и компоненты для сборки снаряжения.', control: 'data-reference="forge" aria-haspopup="dialog"' },
    { icon: 'prism', title: 'Глоссарий', description: 'Предметы, монстры и их особые эффекты.', control: 'data-reference="glossary" aria-haspopup="dialog"' },
    { icon: 'hourglass', title: 'Правила', description: 'Как устроены бой, заряд, награды и расчёт урона.', control: 'data-reference="rules" aria-haspopup="dialog"' },
  ];
  return `<section class="knowledge-screen" aria-labelledby="knowledge-title">
    <button class="button subtle knowledge-back" type="button" data-action="open-title"><span aria-hidden="true">←</span> На главный экран</button>
    <div class="knowledge-heading">
      <div class="title-ornament" aria-hidden="true">✷</div>
      <h1 id="knowledge-title" tabindex="-1">Кладовая знаний</h1>
    </div>
    <div class="knowledge-grid">${entries.map(({ icon, title, description, control }) => `<button class="knowledge-card" type="button" ${control}>
      ${sprite(icon, 'knowledge-art')}
      <span class="knowledge-card-copy"><strong>${title}</strong><span>${description}</span></span>
      <span class="knowledge-arrow" aria-hidden="true">→</span>
    </button>`).join('')}</div>
  </section>`;
}

function draftPanel() {
  const equipped = state.draftChoices.filter(item => state.draftSelection.has(item.id));
  const slots = Array.from({ length: MAX_RUNES }, (_, index) => {
    const item = equipped[index];
    return item ? `<button class="draft-slot filled" data-action="draft-pick" data-value="${item.id}" aria-label="Убрать ${item.name}">${sprite(item.id)}</button>`
      : '<span class="draft-slot draft-empty" aria-hidden="true">+</span>';
  }).join('');
  return `<section class="panel panel-pad draft-panel">
    <div class="section-heading"><h1 tabindex="-1">Стартовый набор</h1><span class="charge-spend">${equipped.length} / ${MAX_RUNES}</span></div>
    <p class="muted">Выбери шесть предметов на три боя. Каждый можно применить один раз за секцию. Общий запас — 12 единиц заряда.</p>
    <div class="draft-bar" aria-label="Выбранные предметы">${slots}</div>
    <div class="rune-grid draft-grid">${state.draftChoices.map(item => runeCard(item, {
      active: state.draftSelection.has(item.id), action: 'draft-pick',
      disabled: equipped.length === MAX_RUNES && !state.draftSelection.has(item.id),
    })).join('')}</div>
    <button class="button primary draft-confirm" data-action="start-run" ${equipped.length === MAX_RUNES ? '' : 'disabled'}>Начать поход</button>
  </section>`;
}

function battleButton() {
  const locked = state.tutorialReturn && currentTutorialStep().id !== 'fight';
  return `<button class="button primary battle-button" data-action="fight" ${locked ? 'disabled title="Дойди до шага «Начало боя»"' : ''}>Начать бой <span aria-hidden="true">✦</span></button>`;
}

function forecastPanel(fight) {
  const remaining = Math.max(0, state.health - fight.loss);
  const turns = remaining ? fight.rounds : traceFight(hero(), currentEnemy(), selection(), state.health).frames.at(-1).turn;
  return `<div class="panel-pad forecast">
    <p class="caption">Урон за удар</p>
    <div class="damage-number">${fight.damage}</div>
    <dl class="forecast-values">
      ${fight.firstDamage !== fight.damage ? `<div><dt class="stat-label">${sprite('opening')}Первый удар</dt><dd class="warm">${fight.firstDamage}</dd></div>` : ''}
      <div><dt class="stat-label">${sprite('strike')}${remaining ? 'Ударов до победы' : 'Ударов до поражения'}</dt><dd>${turns}</dd></div>
      <div><dt class="stat-label">${sprite('counter')}Потери здоровья</dt><dd>${state.health - remaining} HP</dd></div>
      <div><dt class="stat-label">${sprite('health')}Здоровье после боя</dt><dd class="${remaining ? 'good' : 'danger'}">${remaining} HP</dd></div>
      <div><dt class="stat-label">${sprite('charge')}Останется заряда</dt><dd class="warm">${state.energy - fight.cost}</dd></div>
    </dl>
    ${fight.absorbed || fight.stunned ? `<div class="effect-row forecast-effects">${fight.stunned ? chip('stun', 'Контратака отменена') : ''}${fight.absorbed ? chip('block', `Поглощено ${fight.absorbed} HP`) : ''}</div>` : ''}
    ${remaining ? '' : '<p class="danger warning">Герой погибнет с этим набором.</p>'}
    ${battleButton()}
  </div>`;
}

function methodsPanel() {
  const search = currentSearch();
  const plan = currentPlan();
  const chosenPlan = plan.openings.find(option => option.mask === state.planMask) ?? plan.best;
  const percentage = (100 * plan.winningRoutes / plan.totalRoutes).toFixed(1).replace('.', ',');
  const step = search.trace[state.traceStep];
  const suggested = search.best?.runes ?? [];
  return `<div class="panel-pad methods">
    <section>
      <h3>Ветви и границы</h3>
      <p class="muted">Ищем минимум потерь. Затем выбираем меньше ударов, меньший расход заряда и больший урон. Для оценки ветви разрешаем даже части предметов. Если и это не поможет, ветвь отсекаем.</p>
      <label class="limit-label" for="charge-limit">Лимит на бой <strong>${chargeAmount(state.limit)}</strong></label>
      <input id="charge-limit" data-action="limit" type="range" min="0" max="${state.energy || 1}" value="${state.limit}" ${state.energy ? '' : 'disabled'}>
      <p class="method-result"><strong class="metric-row"><span>${search.best.loss >= state.health ? 'Поражение' : `Потери ${search.best.loss} HP`}</span><span>Урон за удар ${search.best.damage}</span></strong><small>${suggested.map(rune => rune.name).join(', ') || 'Пустой набор'}</small></p>
      <div class="trace">
        <p><strong>${step.move}</strong><small>${itemList(step.chosen)}</small></p>
        <p class="trace-note">${step.note}</p>
        <small>${step.best.loss >= state.health ? `Для победы пока нужно хотя бы ${step.best.loss + 1} HP. У героя ${state.health}.` : `Минимум потерь к этому шагу — ${step.best.loss} HP.`}</small>
        <p class="trace-metadata metric-row">${chargeAmount(step.cost)}<span>${step.bound === undefined ? 'Вне бюджета' : 'Не менее ' + step.bound.loss + ' HP урона от врага'}</span></p>
        <div class="trace-nav">
          <button class="button outline" data-action="trace-back" ${state.traceStep === 0 ? 'disabled' : ''}>Назад</button>
          <span>${state.traceStep + 1} / ${search.trace.length}</span>
          <button class="button outline" data-action="trace-next" ${state.traceStep === search.trace.length - 1 ? 'disabled' : ''}>Шаг</button>
        </div>
      </div>
      <button class="button outline wide" data-action="apply-local">Выбрать этот набор</button>
    </section>
    <section>
      <h3>План Беллмана</h3>
      <p class="muted">Сначала сравни число побед, затем оставшиеся HP и заряд. Выбери строку, чтобы проверить набор.</p>
      <p class="method-result"><strong>${percentage}% победных раскладок</strong><small>${plan.winningRoutes} из ${plan.totalRoutes} возможных на оставшиеся бои</small></p>
      <div class="plans" tabindex="0" aria-label="Варианты расхода заряда">
        <table>
          <thead><tr><th>Первый набор</th><th>Победы</th><th>HP</th></tr></thead>
          <tbody>${plan.openings.map(option => `<tr class="${option === plan.best ? 'best' : ''}"><td><button class="plan-option metric-row" data-action="plan-option" data-value="${option.mask}" aria-pressed="${option === chosenPlan}"><span>${option.runes.map(rune => rune.name).join(' + ') || 'Базовая атака'}</span>${chargeAmount(option.cost)}</button></td><td>${option.wins}</td><td>${option.hp}</td></tr>`).join('')}</tbody>
        </table>
      </div>
      <dl class="plan-steps">${chosenPlan.steps.map((option, index) => `<div><dt class="metric-row"><span>${state.enemies[state.room + index].name}</span>${chargeAmount(option.cost)}</dt><dd>${option.runes.map(rune => rune.name).join(', ') || 'Базовая атака'}</dd></div>`).join('')}</dl>
      <button class="button outline wide" data-action="apply-plan">Выбрать предметы по плану</button>
      <button class="button subtle wide" data-action="lesson" data-value="example">Разбор секции →</button>
    </section>
  </div>`;
}

function sidebar(fight) {
  const methods = state.tab === 'methods';
  return `<aside class="panel sidebar" aria-label="Планирование боя">
    <div class="tabs">
      <button data-action="tab" data-value="forecast" aria-pressed="${!methods}">Прогноз</button>
      <button data-action="tab" data-value="methods" aria-pressed="${methods}">Методы</button>
    </div>
    ${methods ? methodsPanel() : forecastPanel(fight)}
  </aside>`;
}

function frameContent(frame) {
  if (!frame) return '<small>Начало боя</small>';
  const flags = frame.flags.filter(effect => effect !== 'block').map(effect => {
    const blocked = effect === 'plating' ? frame.plating : effect === 'barrier' ? frame.barrier : 0;
    return chip(effect, effectNames[effect] + (blocked ? ' · ' + blocked : ''));
  });
  if (frame.absorbed) flags.push(chip('block', 'Поглощено ' + frame.absorbed));
  const amount = frame.kind === 'renewal' ? '+' + frame.amount + ' HP'
    : frame.kind === 'stun' ? 'Контратака отменена' : '−' + frame.amount + ' HP';
  const incoming = frame.kind === 'counter' ? ' · Сила ' + frame.incoming : '';
  return `<small>Ход ${frame.turn} · ${effectNames[frame.kind]}${incoming}</small><strong>${amount}</strong>
    <div class="effect-row frame-flags">${flags.join('')}</div>`;
}

function replayItems(runes, frame, shieldSpent) {
  return runes.map(rune => {
    const effects = frame?.items.filter(item => item.id === rune.id) ?? [];
    const notes = effects.map(item => {
      if (item.blocked) return (item.effect === 'shield' ? 'Щит' : 'Защита') + ' · поглощено ' + item.blocked;
      if (item.effect === 'stun') return 'Оглушение';
      const type = item.effect === 'magic' ? 'Магия' : 'Физический удар';
      return item.opening ? type + ' · первый удар усилен' : type;
    });
    const spent = shieldSpent && rune.type === 'shield' && !rune.guard && !effects.length;
    const note = notes.join(' · ') || (spent ? 'Щит израсходован' : '');
    return `<div class="arena-item ${effects.length ? 'active' : spent ? 'spent' : ''}">${sprite(rune.id)}
      <span><strong>${rune.name}</strong><small>${note}</small></span></div>`;
  }).join('');
}

function battleReplay(replay, enemy, maxHp) {
  const frame = replayPlaying ? null : replay.frames.at(-1);
  const hp = frame?.heroHp ?? replay.startHeroHp;
  const enemyHp = frame?.enemyHp ?? replay.startEnemyHp;
  const runes = selection();
  const fighter = (side, name, art, value, max) => `<div class="replay-fighter replay-${side}" data-down="${value <= 0}">
    <div class="arena-avatar"><div class="replay-portrait">${art}</div><span class="arena-hit-art" aria-hidden="true"></span>
    <span class="arena-float" aria-hidden="true"></span></div>
    <strong>${name}</strong><small data-replay-${side}>${value} / ${max} HP</small>
    <div class="meter ${side === 'hero' ? 'health-meter' : 'enemy-meter'}" aria-hidden="true"><span data-meter-${side} style="width:${100 * value / max}%"></span></div>
  </div>`;
  return `<div class="battle-replay" data-replay>
    <div class="arena-stage">
      ${fighter('hero', 'Искатель', sprite('hero'), hp, maxHp)}
      <span class="arena-lane" aria-hidden="true"><i></i></span>
      ${fighter('enemy', enemy.name, `<span class="replay-enemy-art creature-art ${enemy.art}"></span>`, enemyHp, replay.startEnemyHp)}
    </div>
    <div class="replay-impact" data-replay-impact role="status" aria-atomic="true">${frameContent(frame)}</div>
    ${runes.length ? `<div class="arena-items" aria-label="Предметы на бой">${replayItems(runes, frame, !replayPlaying && replay.frames.some(step => step.shieldSpent))}</div>` : ''}
  </div>`;
}

function finishReplay(withSound = false) {
  const moveFocus = document.activeElement?.dataset.action === 'skip-replay';
  if (withSound) playBattleSound(state.last.won ? 'victory' : 'loss');
  render();
  if (moveFocus) app.querySelector('.outcome .button.primary')?.focus({ preventScroll: true });
}

function playReplay() {
  const arena = app.querySelector('[data-replay]');
  const { replay } = state.last;
  const { maxHp } = hero();
  const runes = selection();
  const items = arena.querySelector('.arena-items');
  let shieldSpent = false;
  function setFrame(index) {
    const frame = replay.frames[index];
    const target = frame.kind === 'counter' ? 'hero' : 'enemy';
    const magic = frame.items.some(item => item.effect === 'magic');
    const physical = frame.items.some(item => item.effect === 'physical');
    const cue = frame.kind === 'strike' ? (magic && physical ? 'mixed' : magic ? 'magic' : 'blade')
      : frame.absorbed ? 'block' : frame.kind;
    arena.dataset.beat = 'windup';
    arena.dataset.impact = frame.kind;
    arena.dataset.cue = cue;
    arena.querySelectorAll('.arena-float').forEach(label => { label.textContent = ''; });
    if (items) items.innerHTML = replayItems(runes, frame, shieldSpent);
    arena.querySelector('[data-replay-impact]').innerHTML = `<small>Ход ${frame.turn}</small><strong>${effectNames[frame.kind]}</strong>`;
    replayTimer = setTimeout(() => {
      arena.dataset.beat = 'hit';
      shieldSpent ||= frame.shieldSpent;
      for (const [side, hp, max] of [['hero', frame.heroHp, maxHp], ['enemy', frame.enemyHp, replay.startEnemyHp]]) {
        arena.querySelector('[data-replay-' + side + ']').textContent = hp + ' / ' + max + ' HP';
        arena.querySelector('[data-meter-' + side + ']').style.width = 100 * hp / max + '%';
        arena.querySelector('.replay-' + side).dataset.down = String(hp === 0);
      }
      const healthPanel = app.querySelector('.hero-health');
      healthPanel.querySelector('strong').innerHTML = frame.heroHp + ' <small>/ ' + maxHp + '</small>';
      healthPanel.querySelector('.meter span').style.width = 100 * frame.heroHp / maxHp + '%';
      arena.querySelector('[data-replay-impact]').innerHTML = frameContent(frame);
      const number = frame.kind === 'stun' ? 'Оглушение' : (frame.kind === 'renewal' ? '+' : '−') + frame.amount;
      arena.querySelector('.replay-' + target + ' .arena-float').textContent = number;
      playBattleSound(cue === 'mixed' ? 'magic' : cue);
      replayTimer = setTimeout(() => {
        if (index + 1 === replay.frames.length) finishReplay(true);
        else setFrame(index + 1);
      }, 930);
    }, 270);
  }
  replayTimer = setTimeout(() => setFrame(0), 430);
}

function replayLog(replay, runes = selection(), title = 'Ход боя') {
  return `<details class="outcome-comparison"><summary>${title}</summary><ol class="replay-log">
    ${replay.frames.map(frame => {
      const result = frame.kind === 'stun' ? 'Контратака отменена'
        : (frame.kind === 'renewal' ? '+' : '−') + frame.amount + ' HP';
      const sources = frame.items.map(item => {
        const rune = runes.find(rune => rune.id === item.id);
        return chip(rune.id, rune.name + (item.blocked ? ' · поглощено ' + item.blocked : ''));
      });
      for (const flag of frame.flags) {
        if (flag === 'block') continue;
        const blocked = flag === 'plating' ? frame.plating : flag === 'barrier' ? frame.barrier : 0;
        sources.push(chip(flag, effectNames[flag] + (blocked ? ' · ' + blocked : '')));
      }
      if (frame.baseGuard) sources.push(chip('guard', 'Защита героя · ' + frame.baseGuard));
      return `<li><small>Ход ${frame.turn}</small> ${effectNames[frame.kind]} · ${result} ${sources.join(' ')}</li>`;
    }).join('')}</ol></details>`;
}

function resultPanel() {
  const { won, rounds, loss, cost, replay } = state.last;
  const finalBattle = state.room === state.enemies.length - 1;
  const tutorial = state.tutorialReturn;
  const trainingMessage = won ? 'Можешь проверить другой набор или перейти к наградам.' : 'В походе поражение завершает игру. Здесь можно повторить бой или отдельно посмотреть пример лагеря.';
  if (replayPlaying) return `<section class="panel panel-pad outcome">
    <div class="section-heading"><h2>Бой</h2></div>
    ${battleReplay(replay, currentEnemy(), hero().maxHp)}
    <div class="outcome-actions"><button class="button outline" data-action="skip-replay">Пропустить</button></div>
  </section>`;
  return `<section class="panel panel-pad outcome ${won ? 'outcome-win' : 'outcome-loss'}">
    <div class="section-heading"><h2>${won ? 'Победа' : tutorial ? 'Голем победил' : 'Поход окончен'}</h2></div>
    ${battleReplay(replay, currentEnemy(), hero().maxHp)}
    <div class="effect-row battle-numbers">${won ? chip('strike', `Удары ${rounds}`) : ''}${chip('health', `Потери ${loss} HP`)}${chip('charge', `Заряд ${cost}`)}</div>
    ${replayLog(replay)}
    ${tutorial ? `<p class="muted tutorial-result-note">${trainingMessage}</p>` : ''}
    <div class="outcome-actions">${tutorial
      ? '<button class="button outline" data-action="retry-tutorial">Попробовать другой набор</button>'
      : won ? `<button class="button primary" data-action="advance">${finalBattle ? 'Забрать награду' : 'К следующему бою'}</button>`
      : `<button class="button primary" data-action="review">Разбор решений</button>
         <button class="button outline" data-action="retry">Повторить поход</button>`}
    <button class="button outline" data-action="replay">Повтор боя</button></div>
  </section>`;
}

function visibleGear() {
  if (state.lesson) return state.lesson;
  return state.screen === 'reward' && state.rewardStep === 3 ? state.camp : state;
}

const recipeLocations = { equipped: 'В боевых слотах', backpack: 'В рюкзаке', missing: 'Нет предмета' };

function recipeLocationIcon(location) {
  return `<span class="location-icon location-${location}" aria-hidden="true"></span>`;
}

function recipesLegend() {
  return `<ul class="recipe-legend" aria-label="Обозначения компонентов">${Object.entries(recipeLocations).map(([location, label]) =>
    `<li>${recipeLocationIcon(location)}<span>${label}</span></li>`
  ).join('')}</ul>`;
}

function recipeCards(gear, { interactive = false } = {}) {
  const items = allOwnedRunes(gear);
  const equipped = new Set(gear.runes.filter(Boolean).map(item => item.id));
  const available = new Set(items.map(item => item.id));
  const visible = interactive ? recipes.filter(recipe => recipeAvailable(recipe, items, recipeSector())) : recipes;
  return visible.map(recipe => {
    const rune = recipe.rune;
    const crafted = available.has(rune.id);
    const ready = recipeAvailable(recipe, items, recipeSector()) && !gear.forged && (gear !== state.camp || items.length > gear.runes.length);
    const parts = recipe.parts.map(id => ({
      id, name: runeNames.get(id), status: equipped.has(id) ? 'equipped' : available.has(id) ? 'backpack' : 'missing',
    }));
    return `<article class="recipe">
      <div class="recipe-heading"><h4>${rune.name}</h4><span class="rune-cost">${chargeAmount(rune.cost)}</span></div>
      <div class="recipe-tree">
        <div class="recipe-product">${sprite(rune.id)}</div>
        <div class="recipe-branches" aria-hidden="true">${parts.map(part => `<span class="branch-${part.status}"></span>`).join('')}</div>
        <div class="recipe-parts">${parts.map(part => `<div class="recipe-part part-${part.status}" title="${part.name} (${recipeLocations[part.status].toLowerCase()})">
          <div class="recipe-component">${sprite(part.id)}<span class="recipe-mark" role="img" aria-label="${recipeLocations[part.status]}">${recipeLocationIcon(part.status)}</span></div><small>${part.name}</small>
        </div>`).join('')}</div>
      </div>
      <div class="effect-row recipe-effects">${runePrimary(rune)}${runeTraits(rune)}</div>
      ${interactive
        ? `<button class="button outline" data-action="recipe-pick" data-value="${rune.id}" aria-label="Собрать предмет ${rune.name}">Собрать</button>`
        : crafted || ready ? `<p class="recipe-status">${crafted ? 'Уже в наборе' : 'Готово к сборке'}</p>` : ''}
    </article>`;
  }).join('');
}

function inventoryTile(rune, { action, value, active, disabled, label, slot, zone } = {}) {
  const contents = rune ? `${sprite(rune.id, 'inventory-art')}<strong>${rune.name}</strong><small class="inventory-cost">${chargeAmount(rune.cost)}</small>
    <span class="effect-row inventory-effects">${runePrimary(rune)}${runeTraits(rune)}</span>`
    : '<span class="inventory-empty-icon" aria-hidden="true">+</span><span>Пусто</span>';
  const number = slot ? `<span class="inventory-slot-number">${slot}</span>` : '';
  if (!action) return `<div class="inventory-tile ${rune ? rune.type : 'empty'}">${number}${contents}</div>`;
  const description = rune ? `${label} (${runeDetail(rune)})` : label;
  return `<button type="button" class="inventory-tile ${rune ? rune.type : 'empty'}" data-action="${action}" data-value="${value}" data-camp-zone="${zone}"
    ${rune ? 'data-camp-rune' : ''} aria-label="${description}" aria-pressed="${Boolean(active)}" ${disabled ? 'aria-disabled="true"' : ''}>${number}${contents}${rune ? '<span class="inventory-grip" aria-hidden="true"></span>' : ''}</button>`;
}

function inventoryPanel(gear, { editable = false } = {}) {
  const source = state.campSelection;
  const chosen = editable && campRuneAt(gear, source);
  const slots = Array.from({ length: gear.runes.length }, (_, index) => {
    const rune = gear.runes[index];
    const active = editable && sameLocation(source, { zone: 'slot', index });
    const slot = index + 1;
    const label = chosen && !active ? (rune ? `Заменить ${rune.name} на ${chosen.name}` : `Поставить ${chosen.name} в слот ${slot}`)
      : rune ? `Выбрать предмет ${rune.name} в слоте ${slot}` : `Пустой слот ${slot}`;
    return inventoryTile(rune, {
      slot, action: editable ? 'camp-slot' : '', value: index, disabled: !rune && !chosen,
      active, label, zone: 'slot',
    });
  }).join('');
  const backpack = gear.backpack.map(rune => inventoryTile(rune, {
    action: editable ? 'camp-select' : '', value: rune.id, active: editable && sameLocation(source, { zone: 'pack', id: rune.id }),
    label: chosen && source.zone === 'slot' ? `Обменять ${chosen.name} на ${rune.name}` : `Выбрать предмет ${rune.name} из рюкзака`,
    zone: 'pack',
  })).join('');
  const note = chosen ? `Выбран «${chosen.name}». Нажми на место, куда хочешь его переместить.` : 'Перетащи предмет или выбери его и нажми на нужный слот.';
  return `<div class="inventory${editable ? ' inventory-editable' : ''}">
    ${editable ? `<div class="inventory-toolbar"><p class="muted inventory-note" aria-live="polite">${note}</p>
      ${chosen && source.zone === 'slot' ? '<button class="button subtle" data-action="camp-stow">Убрать в рюкзак</button>' : ''}</div>` : ''}
    <div class="inventory-equipped">
      <h3 class="stat-label">${recipeLocationIcon('equipped')}Боевые слоты <small>${equippedCount(gear)} / ${gear.runes.length}</small></h3>
      <div class="inventory-grid inventory-slots">${slots}</div>
    </div>
    <h3 class="stat-label">${recipeLocationIcon('backpack')}Рюкзак <small>${gear.backpack.length}</small></h3>
    <div class="inventory-pack-zone" ${editable ? 'data-camp-zone="pack"' : ''}>
      ${backpack ? `<div class="inventory-grid inventory-pack">${backpack}</div>` : '<p class="muted inventory-note">Рюкзак пуст.</p>'}
    </div>
  </div>`;
}

function campPanel() {
  const gear = state.camp;
  const incoming = state.offers.find(rune => rune.id === state.runePick);
  const available = allOwnedRunes(gear);
  const readyRecipes = gear.forged || available.length <= gear.runes.length ? 0 : recipes.filter(recipe => recipeAvailable(recipe, available, recipeSector())).length;
  const crafted = recipes.find(recipe => recipe.rune.id === gear.forged);
  const forging = state.campMode === 'forge';
  const filled = equippedCount(gear) === gear.runes.length;
  return `${incoming ? `<div class="reward-incoming">${sprite(incoming.id)}<span><small>Награда получена</small><strong>${incoming.name}</strong></span></div>` : ''}
    <div class="reward-modes" role="tablist" aria-label="Управление снаряжением">
      <button class="button outline" id="camp-equipment-tab" role="tab" data-action="camp-mode" data-value="equipment" aria-controls="camp-equipment-panel" aria-selected="${!forging}" tabindex="${forging ? -1 : 0}">Снаряжение</button>
      <button class="button outline" id="camp-forge-tab" role="tab" data-action="camp-mode" data-value="forge" aria-controls="camp-forge-panel" aria-selected="${forging}" tabindex="${forging ? 0 : -1}">Кузница <span>${readyRecipes || ''}</span></button>
    </div>
    <div role="tabpanel" id="camp-equipment-panel" aria-labelledby="camp-equipment-tab" ${forging ? 'hidden' : ''}>${forging ? '' : inventoryPanel(gear, { editable: true })}</div>
    <div role="tabpanel" id="camp-forge-panel" aria-labelledby="camp-forge-tab" ${forging ? '' : 'hidden'}>${forging ? (readyRecipes ? `${recipesLegend()}<p class="muted forge-note">Кузница соберёт один предмет за секцию. Оба компонента будут потрачены.</p><div class="recipe-grid">${recipeCards(gear, { interactive: true })}</div>`
      : `<p class="muted inventory-note">${crafted ? `За эту секцию собран «${crafted.rune.name}».` : available.length <= gear.runes.length ? `Для сборки нужен запасной предмет, чтобы заполнить все ${gear.runes.length} слотов.` : 'Для сборки нужны оба компонента. Загляни в «Рецепты», чтобы увидеть, чего не хватает.'}</p>`) : ''}</div>
    <div class="camp-finish">
      ${filled ? '' : '<p class="muted">Заполни свободные боевые слоты из рюкзака.</p>'}
      <button class="button primary" data-action="next-sector" ${filled && (!state.tutorialReturn || currentTutorialStep().id === 'descend') ? '' : 'disabled'}>${state.tutorialReturn && currentTutorialStep().id === 'descend' ? 'Завершить обучение' : 'Спуститься глубже'}</button>
    </div>`;
}

function rewardPanel() {
  const step = state.rewardStep;
  const headings = ['Повысить характеристику', 'Выбрать предмет', 'Снаряжение в лагере'];
  let content;

  if (step === 1) {
    content = `<div class="rune-grid reward-stats">${attributes.map(attribute => `<button class="rune attribute" type="button" data-action="stat-pick" data-value="${attribute.id}" aria-pressed="${state.statPick === attribute.id}">
      ${sprite(attribute.id, 'attribute-icon')}<strong>${attribute.name}</strong><span class="effect-row">${upgradeBonuses(attribute.id).map(args => chip(...args)).join('')}</span>
    </button>`).join('')}</div>${state.offers.length ? '' : '<p class="muted forge-note">Все награды с предметами уже появлялись. После улучшения откроется лагерь.</p>'}`;
  } else if (step === 2) {
    content = `<div class="rune-grid reward-offers">${state.offers.map(rune => runeCard(rune, {
      active: state.runePick === rune.id, action: 'reward-pick',
    })).join('')}</div>`;
  } else content = campPanel();

  return `<section class="panel panel-pad reward">
    <header class="reward-header">
      <p class="muted">${state.tutorialReturn ? 'Пример награды за секцию' : 'Награда за секцию'}</p>
      <ol class="reward-progress" aria-label="Получение награды">
        ${[[1, 'Прокачка'], [2, 'Предмет'], [3, 'Лагерь']].filter(([index]) => index !== 2 || state.offers.length).map(([index, name], position) => `<li class="${index < step ? 'done' : ''}" ${index === step ? 'aria-current="step"' : ''}>
          <span aria-hidden="true">${index < step ? '✓' : position + 1}</span>${name}
        </li>`).join('')}
      </ol>
    </header>
    <h2 tabindex="-1" data-reward-heading>${headings[step - 1]}</h2>
    ${content}
    ${step > 1 ? '<div class="reward-back"><button class="button subtle" data-action="reward-back">Назад</button></div>' : ''}
  </section>`;
}

function itemList(items) {
  return items.map(item => item.name).join(' + ') || 'Базовая атака';
}

function lessonHeader(title) {
  const active = state.lesson?.mode ?? 'trial';
  return `<div class="title-row lesson-header"><h1 tabindex="-1">${title}</h1>
    <nav aria-label="Разделы обучения">${[['trial', 'Пробный бой'], ['example', 'Разбор секции'], ['practice', 'Практика']].map(([mode, label]) =>
      `<button class="button subtle" data-action="lesson" data-value="${mode}" aria-pressed="${mode === active}">${label}</button>`).join('')}
      ${state.lesson ? '<button class="button outline" data-action="leave-tutorial">Выйти из обучения</button>' : ''}
    </nav></div>`;
}

function createLesson(mode, settings = {}) {
  const demo = mode === 'example';
  const practice = practiceScenarioData;
  const roster = demo ? ['seer', 'sentinel', 'crypt-mage'] : practice.roster;
  const ids = demo ? ['ash', 'lance', 'sabre', 'sunstone', 'glass-dagger', 'amulet'] : practice.runes;
  const enemies = roster.map(art => {
    const enemy = creatures.find(entry => entry.art === art);
    return demo ? enemy : scaleThreat(enemy, practice.threat);
  });
  const runes = ids.map(id => runePool.find(item => item.id === id));
  const health = demo ? 28 : (settings.health ?? practice.health);
  const energy = demo ? 12 : (settings.energy ?? practice.energy);
  return {
    mode, seed: practice.seed,
    scenarioId: demo ? 'example-v1' : `${practice.scenarioId}-h${health}-e${energy}`,
    hero: hero(), health, energy, enemies, runes, backpack: [], attempts: settings.attempts ?? [],
    assignments: enemies.map(() => []), room: 0, steps: [], choice: null,
  };
}

function practiceItem(id) {
  const lesson = state.lesson;
  if (lesson?.mode !== 'practice' || lesson.steps.length) return;
  const group = lesson.assignments[lesson.room];
  const item = lesson.runes.find(rune => rune.id === id);
  const selected = group.indexOf(item);
  if (selected >= 0) {
    group.splice(selected, 1);
    return;
  }
  const used = lesson.assignments.flat();
  if (!item || used.includes(item) || loadoutSlots(group) + loadoutSlots([item]) > RUNE_SLOTS || loadoutCost(used) + item.cost > lesson.energy) return;
  group.push(item);
}

function playPracticeFight() {
  const lesson = state.lesson;
  if (lesson?.mode !== 'practice' || lesson.result) return;
  const index = lesson.steps.length;
  const runes = lesson.assignments[index];
  const previous = lesson.steps.at(-1);
  const health = previous?.hp ?? lesson.health;
  const energy = previous?.energy ?? lesson.energy;
  const replay = traceFight(lesson.hero, lesson.enemies[index], runes, health);
  const hp = replay.frames.at(-1).heroHp;
  lesson.steps.push({ runes, hp, energy: energy - loadoutCost(runes), loss: health - hp, replay });
  if (hp === 0 || lesson.steps.length === lesson.enemies.length) {
    const plan = solveRoute({ ...lesson, countRoutes: true });
    const opening = openingFor(plan, lesson.assignments[0]);
    const wins = lesson.steps.length - Number(hp === 0);
    lesson.result = { best: plan.best, opening, wins, hp, energy: lesson.steps.at(-1).energy };
    lesson.attempts.push({ source: 'Эта попытка', scenarioId: lesson.scenarioId, wins, hp, energy: lesson.result.energy });
    if (!lesson.record || compareOutcome(lesson.result, lesson.record) < 0) {
      lesson.record = { wins, hp, energy: lesson.result.energy };
    }
  }
}

function openingFor(plan, items) {
  return plan.openings.find(option => option.runes.length === items.length && items.every(item => option.runes.includes(item)));
}

function lessonEnemies(lesson, selectable = false) {
  return `<div class="lesson-enemies">${lesson.enemies.map((enemy, index) => {
    const group = lesson.assignments[index];
    const selected = selectable && lesson.room === index;
    return `<article class="panel lesson-enemy ${selected ? 'chosen' : ''}">
      <div class="lesson-portrait creature-art ${enemy.art}"><div class="enemy-painting"></div>
        <h2><small>Бой ${index + 1}</small>${enemy.name}</h2>
      </div>
      ${enemyStats(enemy)}
      ${selectable ? `<button class="button outline" data-action="practice-room" aria-label="Бой ${index + 1}. ${enemy.name}. ${itemList(group)}" data-value="${index}" aria-pressed="${selected}">
        <strong>${itemList(group)}</strong>${chargeAmount(loadoutCost(group))}</button>` : ''}
    </article>`;
  }).join('')}</div>`;
}

function planBreakdown(lesson, title, steps, { opening, highlight = -1, toggle = '', simulate = false } = {}) {
  let hp = lesson.health;
  let energy = lesson.energy;
  const used = new Set();
  return `<section class="panel panel-pad breakdown">
    ${toggle ? `<div class="breakdown-heading"><h2>${title}</h2>${toggle}</div>` : `<h2>${title}</h2>`}
    <ol>${steps.map((step, index) => {
      const before = hp;
      hp = Math.max(0, hp - step.loss);
      energy -= loadoutCost(step.runes);
      step.runes.forEach(item => used.add(item));
      const rest = lesson.runes.filter(item => !used.has(item));
      const replay = simulate ? traceFight(lesson.hero, lesson.enemies[index], step.runes, before) : step.replay;
      return `<li${index === highlight ? ' class="key-decision"' : ''}><div><strong>${index + 1}. ${lesson.enemies[index].name}</strong>
        <span class="${hp ? 'good' : 'danger'}">${before} → ${hp} HP</span>${chargeAmount(energy)}</div>
        <span>${itemList(step.runes)}</span>
        ${!hp ? '<small class="danger">Поражение</small>' : index < lesson.enemies.length - 1 ? `<small>В запасе — ${rest.map(item => item.name).join(', ') || 'нет предметов'}</small>` : ''}
        ${replay ? replayLog(replay, step.runes, simulate ? 'Расчёт боя' : 'Ход боя') : ''}</li>`;
    }).join('')}</ol>
    ${opening
      ? `<p class="muted">После первого хода выигрышных продолжений — <strong>${opening.completions} из ${opening.totalContinuations}</strong>.</p>`
      : `<p class="review-total">Побед — ${steps.length - Number(hp === 0)} из ${lesson.enemies.length}<strong class="${hp ? 'good' : 'danger'}">${hp} HP</strong>${chargeAmount(energy)}</p>`}
  </section>`;
}

// Replay the player's actual prefix. A move can differ from the optimum
// without ruling out a win, so only flag the first move with no winning tail.
function analyzeDefeat(log) {
  let { health, energy, runes } = log;
  const start = solveRoute(log);
  for (const [index, step] of log.steps.entries()) {
    const plan = index === 0 ? start : solveRoute({
      hero: log.hero, enemies: log.enemies.slice(index), runes, health, energy,
    });
    const choice = openingFor(plan, step.runes);
    if (!choice.completions) {
      const prefix = log.steps.slice(0, index);
      const differs = prefix.some((move, i) => {
        const best = start.best.steps[i].runes;
        return best.length !== move.runes.length || move.runes.some(item => !best.includes(item));
      });
      const rescue = [...prefix, ...plan.best.steps];
      return { index, rescue, differs, best: start.best, alternatives: plan.winningRoutes };
    }
    health -= step.loss;
    energy -= loadoutCost(step.runes);
    runes = runes.filter(item => !step.runes.includes(item));
  }
}

function decisionAdvice(log, { index, rescue }) {
  const actual = log.steps[index];
  const alternative = rescue[index];
  const outcome = index < log.steps.length - 1
    ? 'Ты выиграл этот бой, но после него пройти секцию было уже невозможно.'
    : 'С выбранным набором герой погиб в этом бою.';
  const change = alternative.runes.length
    ? `Можно было взять ${alternative.runes.map(item => '«' + item.name + '»').join(' и ')}.`
    : 'Можно было обойтись базовой атакой.';
  for (let i = index + 1; i < rescue.length; i++) {
    const saved = actual.runes.find(item => rescue[i].runes.includes(item));
    if (saved) return `${outcome} ${change} Так ты сохранил бы «${saved.name}» для ${i === 1 ? 'второго' : 'третьего'} боя (${log.enemies[i].name}).`;
  }
  const savedCharge = loadoutCost(actual.runes) - loadoutCost(alternative.runes);
  const benefit = alternative.loss < actual.loss
    ? `Потери составили бы ${alternative.loss} HP вместо ${actual.loss} HP.`
    : savedCharge > 0 ? `Экономия заряда — ${savedCharge}.` : '';
  return `${outcome} ${change} ${benefit}`;
}

function reviewPanel() {
  const log = state.sectorLog;
  const review = state.review;
  const { index, best, rescue, differs, alternatives, fromStart } = review;
  const enemy = log.enemies[index];
  const toggle = differs ? `<button class="button outline" data-action="review-plan">${fromStart ? 'С моим началом' : 'С начала секции'}</button>` : '';
  const keepPrefix = differs && !fromStart;
  return `<div class="title-row"><h1 tabindex="-1">Разбор последней секции</h1>
      <button class="button outline" data-action="close-review">← К итогу похода</button></div>
    <section class="panel review-cause">
      <span class="route-icon creature-art ${enemy.art}" aria-hidden="true"></span>
      <div><h2>Бой ${index + 1} · ${enemy.name} — решающий выбор</h2>
        <p>${decisionAdvice(log, review)}</p></div>
      <div class="review-count"><small>Выигрышные планы</small><strong>${alternatives} → <span class="danger">0</span></strong><small>до и после выбора</small></div>
    </section>
    <div class="review-stats"><strong>Секция ${state.sector}</strong>В начале секции ${chip('health', log.health + ' HP')}${chargeAmount(log.energy)}
      <span>Молния показывает остаток заряда после боя.</span></div>
    <div class="lesson-options review-plans">
      ${planBreakdown(log, 'Твои решения', log.steps, { highlight: index })}
      ${planBreakdown(log, keepPrefix ? `План Беллмана ${index === 1 ? 'со второго' : 'с третьего'} боя` : 'План Беллмана с начала секции',
        keepPrefix ? rescue : best.steps, { highlight: keepPrefix || !differs ? index : -1, toggle, simulate: true })}
    </div>
    <div class="lesson-footer"><p>${keepPrefix ? 'Слева и справа одинаковое начало. Справа меняются только решения с выделенного боя.' : 'Справа показан лучший план на всю секцию с исходным запасом здоровья, заряда и предметов.'}</p>
      <button class="button primary" data-action="retry">Повторить поход</button></div>`;
}

function examplePanel(lesson) {
  const plan = solveRoute({ ...lesson, countRoutes: true });
  const local = solveLoadout(lesson.runes, lesson.hero, lesson.enemies[0], lesson.energy).best;
  const first = openingFor(plan, local.runes);
  const best = plan.best;
  if (!lesson.choice) return `
    <p class="lesson-intro">Какой первый ход оставит больше здоровья <strong>после трёх боёв</strong>? Считай, что дальше герой каждый раз выбирает лучшее продолжение.</p>
    ${lessonEnemies(lesson)}
    <div class="lesson-options">${[first, best].map(option => `
      <button class="panel panel-pad lesson-choice" data-action="example-pick" data-value="${option === best ? 'route' : 'local'}">
        <span>${option.runes.map(item => sprite(item.id)).join('')}<strong>${itemList(option.runes)}</strong></span>
        <span>После первого боя <strong>${lesson.health - option.loss} HP</strong> ${chargeAmount(lesson.energy - option.cost)}<b>→</b></span>
      </button>`).join('')}</div>
    <section class="panel panel-pad lesson-stock">
      <div class="section-heading"><h2>Снаряжение на три боя</h2>${lessonStats(lesson, lesson.energy)}</div>
      <div class="rune-grid">${lesson.runes.map(item => `<div class="rune ${item.type}">
        <span class="rune-top"><strong>${item.name}</strong>${chargeAmount(item.cost)}</span>
        <span class="effect-row">${runePrimary(item)}${runeTraits(item)}</span>
      </div>`).join('')}</div>
    </section>`;
  return `<p class="lesson-intro">${lesson.choice === 'route' ? 'Верно. Ты сохранил клинок для стража.' : 'Ты сохранил всё здоровье в первом бою. Посмотри, что случилось во втором.'}
    Для каждого первого хода метод Беллмана решает ту же задачу на два оставшихся боя. Если номер боя, HP, заряд и предметы совпадают, он использует уже найденный результат.</p>
    <div class="lesson-options">
      ${planBreakdown(lesson, 'Лучший первый бой · ветви и границы', first.steps, { opening: first })}
      ${planBreakdown(lesson, 'Лучший итог секции · метод Беллмана', best.steps, { opening: best })}
    </div>
    <div class="lesson-footer"><p>С клинком и Солнечным камнем герой побеждает стража за один удар. Потеря ${best.loss} HP в начале экономит ${first.steps[1].loss} HP во втором бою. В итоге остаётся ${best.hp} HP вместо ${first.hp}.</p>
      <button class="button outline" data-action="example-pick" data-value="">Сравнить ещё раз</button>
      <div><button class="button outline" data-action="lesson-report">Скачать журнал расчёта</button>
      <button class="button primary" data-action="lesson" data-value="practice">К практике →</button></div></div>`;
}

function lessonStats(lesson, remaining) {
  return `<p class="metric-row">${chip('health', lesson.health + ' HP')}${chip('physical-damage', lesson.hero.physical + ' физ.')}${chip('magic-damage', lesson.hero.magic + ' маг.')}<strong class="warm">Свободно ${chargeAmount(remaining + ' / ' + lesson.energy)}</strong></p>`;
}

function reportDownload(lesson) {
  const assignments = lesson.mode === 'practice'
    ? lesson.assignments.map(items => items.map(item => item.id)) : null;
  const report = buildLessonReport(lesson, assignments);
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = lesson.mode === 'practice' ? 'practice-0.json' : 'section-example.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function practiceVerification() {
  return `<details class="panel panel-pad">
    <summary>Проверить отчёт практики</summary>
    <p>Выбери JSON из этого учебного сценария. Игра повторно рассчитает исход по назначениям предметов.</p>
    <input type="file" id="practice-report" accept=".json,application/json" aria-label="Файл отчёта практики">
    <p id="practice-verdict" role="status"></p>
  </details>`;
}

function practiceConditions(lesson) {
  const locked = lesson.steps.length > 0 || Boolean(lesson.result) || lesson.assignments.some(items => items.length);
  return `<details class="panel panel-pad practice-conditions" ${lesson.settingsError ? 'open' : ''}>
    <summary>Условия задания</summary>
    <p>Преподаватель может задать начальные HP и заряд для всей группы. Эти значения попадут в сценарий и отчёт.</p>
    <div class="practice-settings">
      <label>Начальные HP <input id="practice-health" type="number" min="1" max="${practiceScenarioData.healthLimit}" step="1" value="${lesson.health}" ${locked ? 'disabled' : ''}></label>
      <label>Запас заряда <input id="practice-energy" type="number" min="1" max="${practiceScenarioData.energyLimit}" step="1" value="${lesson.energy}" ${locked ? 'disabled' : ''}></label>
      <button class="button outline" data-action="practice-settings" ${locked ? 'disabled' : ''}>Применить условия</button>
    </div>
    <p id="practice-settings-status" role="status">${lesson.settingsError ? `${lesson.settingsError} Текущий сценарий: ${lesson.scenarioId}.` : `Сценарий: ${lesson.scenarioId}.`}</p>
  </details>`;
}

function practiceAttempts(lesson) {
  const attempts = lesson.attempts.filter(attempt => attempt.scenarioId === lesson.scenarioId);
  if (!attempts.length) return '<p class="muted">Попыток в этом занятии пока нет.</p>';
  const mean = field => (attempts.reduce((sum, attempt) => sum + attempt[field], 0) / attempts.length).toFixed(1);
  return `<section class="panel panel-pad practice-attempts"><h2>Попытки по сценарию ${lesson.scenarioId}</h2>
    <p>Всего: ${attempts.length}. Среднее: ${mean('wins')} побед, ${mean('hp')} HP, ${mean('energy')} заряда.</p>
    <table><thead><tr><th>Источник</th><th>Победы</th><th>HP</th><th>Заряд</th></tr></thead><tbody>
      ${attempts.map(attempt => `<tr><td>${attempt.source}</td><td>${attempt.wins} из 3</td><td>${attempt.hp}</td><td>${attempt.energy}</td></tr>`).join('')}
    </tbody></table></section>`;
}

function practicePanel(lesson) {
  if (lesson.result) {
    const { best, opening, wins, hp, energy } = lesson.result;
    const matched = wins === best.wins && hp === best.hp && energy === best.energy;
    const feedback = matched ? 'Ты достиг лучшего результата по числу побед, здоровью и заряду.'
      : !opening.completions ? 'После первого хода пути к победе уже не было. Попробуй изменить первый набор.'
      : opening.hp < best.hp ? `При таком начале можно сохранить максимум ${opening.hp} HP. Проверь, какой предмет выгоднее оставить на потом.`
      : hp < best.hp ? 'Начало позволяло сохранить столько же здоровья, сколько в плане Беллмана. Сравни второй и третий бои.'
      : 'Здоровья осталось столько же. Попробуй потратить меньше заряда.';
    return `${practiceConditions(lesson)}<p class="lesson-intro" role="status"><strong>Побед — ${wins} из 3. Осталось ${hp} HP.</strong> ${feedback}</p>
      <div class="lesson-options">
        ${planBreakdown(lesson, 'Твой план', lesson.steps, { opening })}
        ${planBreakdown(lesson, 'План Беллмана', best.steps, { opening: best })}
      </div>
      <div class="lesson-footer"><p>Доля продолжений показывает, сколько допустимых планов на оставшиеся бои ведут к победе при выбранном первом ходе.</p>
        <div><button class="button outline" data-action="lesson-report">Скачать отчёт попытки</button>
        <button class="button primary" data-action="practice-retry">Попробовать ещё раз</button></div></div>
      <p class="lesson-intro">Лучший результат за сеанс — ${lesson.record.wins} из 3 побед, ${lesson.record.hp} HP, ${lesson.record.energy} заряда. Эталон — ${best.wins} из 3 побед, ${best.hp} HP, ${best.energy} заряда.</p>
      ${practiceAttempts(lesson)}${practiceVerification()}`;
  }
  if (lesson.steps.length) {
    const last = lesson.steps.at(-1);
    return `${practiceConditions(lesson)}<p class="lesson-intro">План зафиксирован. Осталось ${last.hp} HP и ${last.energy} ед. заряда. Разбор откроется после завершения попытки.</p>
      <div class="lesson-enemies">${lesson.enemies.map((enemy, i) => {
        const step = lesson.steps[i];
        return `<section class="panel panel-pad practice-result">
          <span class="route-icon creature-art ${enemy.art}"></span><h2>${enemy.name}</h2>
          <p>${itemList(lesson.assignments[i])}</p>
          ${step ? `<strong class="good">Победа. Потери ${step.loss} HP</strong>${replayLog(step.replay, step.runes)}` : '<p class="muted">Бой впереди</p>'}
        </section>`;
      }).join('')}</div>
      <div class="lesson-footer"><button class="button primary" data-action="practice-play">Разыграть бой ${lesson.steps.length + 1} →</button></div>`;
  }
  const group = lesson.assignments[lesson.room];
  const used = lesson.assignments.flat();
  const remaining = lesson.energy - loadoutCost(used);
  return `${practiceConditions(lesson)}<p class="lesson-intro">Выбери бой и назначь до двух предметов. Нажми ещё раз, чтобы снять предмет. Пройди три боя, сохрани как можно больше HP, а при равных HP — заряда.</p>
    ${lessonEnemies(lesson, true)}
    <section class="panel panel-pad practice-loadout">
      <div class="section-heading"><h2>Бой ${lesson.room + 1} · ${lesson.enemies[lesson.room].name}</h2>
        ${lessonStats(lesson, remaining)}</div>
      <div class="rune-grid">${lesson.runes.map(item => {
        const active = group.includes(item);
        const reserved = lesson.assignments.findIndex(items => items.includes(item));
        return runeCard(item, { active, action: 'practice-item', assigned: !active && reserved >= 0 ? reserved + 1 : 0,
          disabled: !active && (reserved >= 0 || loadoutSlots(group) + loadoutSlots([item]) > RUNE_SLOTS || item.cost > remaining) });
      }).join('')}</div>
      <div class="lesson-footer"><p>Без предметов герой атакует сам. После начала боя изменить план нельзя.</p>
        <button class="button primary" data-action="practice-play">Зафиксировать план и начать бой</button></div>
    </section>
    ${practiceVerification()}${practiceAttempts(lesson)}`;
}

function lessonPanel(lesson) {
  const demo = lesson.mode === 'example';
  return lessonHeader(demo ? 'Разбор секции' : lesson.result ? 'Разбор попытки' : 'Самостоятельная секция')
    + (demo ? examplePanel(lesson) : practicePanel(lesson));
}

function tutorialGuide() {
  const step = currentTutorialStep();
  const previous = tutorialSteps[state.tutorialIndex - 1];
  return `<section class="panel tutorial-tip" aria-labelledby="tutorial-step-title">
    <div class="tutorial-copy">
      <p class="tutorial-progress">Шаг ${state.tutorialIndex + 1} из ${tutorialSteps.length}</p>
      <h2 id="tutorial-step-title" tabindex="-1">${step.title}</h2>
      <p id="tutorial-step-description">${step.text}</p>
    </div>
    <div class="tutorial-controls">
      <button class="button subtle" data-action="leave-tutorial">Выйти из обучения</button>
      <button class="button outline" data-action="tutorial-back" ${previous?.phase === step.phase ? '' : 'disabled'}>Назад</button>
      ${step.wait ? '' : `<button class="button primary" data-action="tutorial-next" ${replayPlaying || (step.requiresSelection && !state.selected.size) ? 'disabled' : ''}>${step.nextLabel ?? 'Далее'}</button>`}
    </div>
  </section>`;
}

function focusTutorialStep() {
  const step = currentTutorialStep();
  const guide = app.querySelector('.tutorial-tip');
  const target = app.querySelector(step.target);
  if (!target || !guide) return;
  const bounds = target.getBoundingClientRect();
  const availableTop = guide.getBoundingClientRect().bottom + 14;
  if (bounds.top < availableTop || bounds.bottom > window.innerHeight - 14) {
    const stickyTop = guide.getBoundingClientRect().height + 22;
    window.scrollBy(0, bounds.top - stickyTop);
  }
  const control = step.wait ? (target.matches('button') ? target : target.querySelector('button:not(:disabled)')) : null;
  if (control) control.setAttribute('aria-describedby', 'tutorial-step-description');
  (control ?? guide.querySelector('h2')).focus({ preventScroll: true });
}

function focusScreenHeading() {
  window.scrollTo(0, 0);
  app.querySelector('h1')?.focus({ preventScroll: true });
}

function render(focus, animateBattle = false) {
  replayPlaying = animateBattle;
  setBattleMix(animateBattle);
  if (replayTimer) {
    clearTimeout(replayTimer);
    replayTimer = undefined;
  }
  tutorialTab.setAttribute('aria-pressed', String(Boolean(state.tutorialReturn)));
  document.body.classList.toggle('front-view', Boolean(frontScreen));
  document.body.classList.toggle('title-view', frontScreen === 'title');
  for (const control of runControls) {
    control.hidden = Boolean(frontScreen) || (control.id === 'new-run' && Boolean(state.tutorialReturn));
  }
  if (frontScreen) {
    app.innerHTML = frontScreen === 'title' ? titleScreen() : knowledgeScreen();
    return;
  }
  if (state.screen === 'draft') {
    app.innerHTML = draftPanel();
    if (focus?.dataset.value) {
      [...app.querySelectorAll('.draft-grid [data-action]')].find(card => card.dataset.value === focus.dataset.value)?.focus({ preventScroll: true });
    }
    return;
  }
  if (state.lesson) {
    app.innerHTML = lessonPanel(state.lesson);
    restoreFocus(focus);
    return;
  }
  if (state.screen === 'review') {
    app.innerHTML = reviewPanel();
    restoreFocus(focus);
    return;
  }
  const enemy = currentEnemy();
  const preparing = state.screen === 'prepare';
  const tutorial = state.tutorialReturn;
  const trainingBattle = preparing && Boolean(tutorial);
  const title = tutorial
    ? lessonHeader(state.screen === 'reward' ? 'Пробный лагерь' : 'Пробный бой')
    : `<div class="title-row"><h1 tabindex="-1">Секция ${state.sector}</h1><p class="total-cleared"><span aria-hidden="true">✦</span> Побед за поход <strong>${state.cleared - Number(replayPlaying && state.last.won)}</strong></p></div>`;
  app.innerHTML = `${title}
    ${tutorial ? tutorialGuide() : ''}
    ${state.screen === 'reward' ? '' : tutorial ? `<div class="tutorial-route">${routeBar()}</div>` : routeBar()}
    <div class="game-grid ${trainingBattle ? '' : 'wide-center'}">
      ${heroPanel()}
      <div class="center-column">
        ${state.screen === 'reward' ? rewardPanel() : preparing ? enemyPanel(enemy) + runePanel(trainingBattle ? enemy : undefined) : resultPanel()}
      </div>
      ${trainingBattle ? sidebar(previewFight(hero(), enemy, selection())) : ''}
    </div>`;
  if (tutorial) app.querySelector(currentTutorialStep().target)?.classList.add('tutorial-spotlight');
  restoreFocus(focus);
}

function restoreFocus(focus) {
  if (!focus || focus.isConnected) return;
  const controls = Array.from(app.querySelectorAll('[data-action]:not(:disabled)'));
  const replacement = controls.find(element => element.dataset.action === focus?.dataset.action && element.dataset.value === focus?.dataset.value);
  replacement?.focus({ preventScroll: true });
}

function resolveFight() {
  if (state.screen !== 'prepare' || state.lesson || (state.tutorialReturn && currentTutorialStep().id !== 'fight')) return;
  const enemy = currentEnemy();
  const stats = hero();
  const chosen = selection();
  const fight = previewFight(stats, enemy, chosen);
  const replay = traceFight(stats, enemy, chosen, state.health);
  const won = fight.loss < state.health;
  const loss = Math.min(state.health, fight.loss);
  for (const rune of chosen) state.spent.add(rune.id);
  state.health -= loss;
  state.energy -= fight.cost;
  if (!state.tutorialReturn) {
    state.cleared += Number(won);
    state.sectorLog.steps.push({ runes: chosen, loss, replay });
  }
  state.last = { ...fight, won, loss, replay };
  state.screen = 'result';
  if (state.tutorialReturn) setTutorialStep('replay');
}

function prepareRoom() {
  state.screen = 'prepare';
  state.selected.clear();
  state.limit = Math.min(6, state.energy);
  state.traceStep = 0;
  state.planMask = null;
  state.tab = 'forecast';
  state.last = null;
  planCache = null;
  searchCache = null;
}

function advance() {
  if (state.tutorialReturn || state.screen !== 'result' || !state.last?.won) return;
  if (state.room < state.enemies.length - 1) {
    state.room++;
    prepareRoom();
    return;
  }
  state.screen = 'reward';
  state.statPick = '';
  state.runePick = '';
  state.rewardStep = 1;
  state.camp = null;
  state.campMode = 'equipment';
  state.campSelection = null;
  const owned = allOwnedRunes(state);
  const learned = new Set(owned.map(rune => rune.id));
  const next = state.tutorialReturn ? 99 : state.sector + 1;
  const candidates = shuffled(runePool.filter(rune => itemUnlockSector(rune) <= next && !learned.has(rune.id) && !state.seenDrops.has(rune.id)), state.seed ^ state.sector);
  const component = candidates.find(rune => recipes.some(recipe =>
    recipe.parts.includes(rune.id) && recipeAvailable(recipe, [...owned, rune], next)));
  const prioritized = component ? [component, ...candidates.filter(rune => rune !== component)] : candidates;
  const physical = prioritized.find(rune => rune.type === 'physical');
  const magic = prioritized.find(rune => rune.type === 'magic');
  const defense = prioritized.find(rune => !damageType[rune.type]);
  state.offers = [...new Set([physical, magic, defense, ...prioritized])].filter(Boolean).slice(0, 3);
  for (const offer of state.offers) state.seenDrops.add(offer.id);
}

function nextSector() {
  if (state.screen !== 'reward' || !state.statPick || !state.camp || equippedCount(state.camp) !== state.camp.runes.length) return;
  if (state.tutorialReturn) {
    if (currentTutorialStep().id === 'descend') leaveTutorial();
    return;
  }
  state.stats[state.statPick]++;
  state.runes = state.camp.runes;
  state.backpack = state.camp.backpack;
  state.camp = null;
  state.sector++;
  const { maxHp, recovery } = hero();
  state.health = Math.min(maxHp, state.health + recovery);
  state.maxEnergy = 12 + Math.min(state.sector - 1, 4);
  state.energy = state.maxEnergy;
  prepareSector();
}

function moveSelection(target) {
  state.camp = moveCampRune(state.camp, state.campSelection, target);
  state.campSelection = null;
}

function openBackpack() {
  if (state.screen === 'reward' && state.rewardStep === 3) {
    if (state.tutorialReturn) setTutorialStep('slots');
    state.campMode = 'equipment';
    render();
    app.querySelector('#camp-equipment-tab')?.focus();
    return;
  }
  document.querySelector('#backpack-content').innerHTML = inventoryPanel(state);
  backpackDialog.showModal();
}

function rulesContent() {
  return `<div class="rules-grid">
    <section>
      <h3 class="stat-label">${recipeLocationIcon('equipped')}Старт и секции</h3>
      <p>В «Обучении» есть пробный бой, разбор двух планов и самостоятельная секция. Для похода выбери <strong>6 из 10 предметов</strong>.</p>
      <p>Пройди как можно больше секций. Нажми на любого из трёх врагов в маршруте, чтобы изучить его заранее. После поражения открой «Разбор решений», чтобы найти решающий ход. Повтор возвращает ту же стартовую подборку.</p>
    </section>
    <section>
      <h3 class="stat-label">${sprite('charge')}Заряд и бой</h3>
      <p>Возьми до двух предметов. Каждый можно использовать один раз за секцию, а заряд общий на три боя.</p>
      <div class="effect-row">${chip('strike', 'Герой бьёт первым')}${chip('counter', 'Враг может контратаковать')}</div>
      <p>За каждый удар сложи урон героя и предметов по типам. Броня уменьшает физический урон, сопротивление магии — магический. Сложи результаты и округли вниз. Враг отвечает, только если выжил.</p>
    </section>
    <section>
      <h3 class="stat-label">${sprite('armor-penetration')}Пробитие</h3>
      <p>Базовое и предметное пробитие складываются с убывающей полезностью. Итог применяется ко всему урону соответствующего типа.</p>
      <div class="effect-row">${chip('armor', 'Броня 30%')}<span aria-hidden="true">−</span>${chip('armor-penetration', 'Пробитие 50%')}<span aria-hidden="true">→</span><strong class="good">−20%</strong></div>
      <p>При −20% этот источник наносит на 20% больше своего обычного урона.</p>
      <div class="rules-flow"><strong>20% + 50% → 60%</strong><span>Вторые 50% дают ещё половину от 80 процентных пунктов, оставшихся до 100%. Броня и сопротивление магии считаются отдельно.</span></div>
    </section>
    <section>
      <h3 class="stat-label">${sprite('shield')}Защита</h3>
      <div class="rules-effects">
        <p>${chip('shield', 'Щит')} действует на первую полученную контратаку.</p>
        <p>${chip('guard', 'Снижение урона')} действует на каждую.</p>
        <p>${chip('stun', 'Оглушение')} отменяет первую контратаку.</p>
      </div>
    </section>
    <section>
      <h3 class="stat-label">${recipeLocationIcon('backpack')}Награды и лагерь</h3>
      <p>После трёх побед повысь характеристику и выбери предмет, если в запасе ещё есть награды. Все показанные варианты выбывают до конца похода.</p>
      <p>Снятые предметы сохраняются в рюкзаке. Перед новой секцией восстановятся заряд и часть здоровья.</p>
    </section>
    <section>
      <h3>Кузница</h3>
      <div class="rules-craft" aria-label="Эгида плюс Кольчуга дают Бастион">
        <span>${sprite('aegis')}Эгида</span><span aria-hidden="true">+</span><span>${sprite('mail')}Кольчуга</span><span aria-hidden="true">→</span><span>${sprite('bastion')}Бастион</span>
      </div>
      <p>Два компонента из слотов или рюкзака превращаются в один предмет. За секцию доступна одна сборка.</p>
    </section>
    <section class="rules-methods">
      <h3>Методы в обучении</h3>
      <dl><div><dt>Ветви и границы</dt><dd>Подбирают предметы для одного боя.</dd></div><div><dt>План Беллмана</dt><dd>Распределяет предметы и заряд на оставшиеся бои секции.</dd></div></dl>
    </section>
  </div>`;
}

const actions = {
  'open-title'() { frontScreen = 'title'; },
  'open-knowledge'() { frontScreen = 'knowledge'; },
  'open-run'() { frontScreen = null; },
  'start-tutorial': startTutorial,
  lesson(mode) {
    if (!state.tutorialReturn || !['trial', 'example', 'practice'].includes(mode)) return;
    state.lessons ??= {};
    state.lesson = mode === 'trial' ? null : (state.lessons[mode] ??= createLesson(mode));
  },
  'example-pick'(value) { state.lesson.choice = value; },
  'practice-room'(value) {
    if (state.lesson?.mode === 'practice' && !state.lesson.steps.length && state.lesson.enemies[value]) state.lesson.room = Number(value);
  },
  'practice-settings'() {
    if (state.lesson?.mode !== 'practice' || state.lesson.steps.length || state.lesson.assignments.some(items => items.length)) return;
    const health = Number(document.querySelector('#practice-health').value);
    const energy = Number(document.querySelector('#practice-energy').value);
    if (!Number.isInteger(health) || health < 1 || health > practiceScenarioData.healthLimit ||
        !Number.isInteger(energy) || energy < 1 || energy > practiceScenarioData.energyLimit) {
      state.lesson.settingsError = 'Укажите целые значения HP от 1 до 28 и заряда от 1 до 12.';
      return;
    }
    const attempts = state.lesson.attempts;
    state.lesson = state.lessons.practice = createLesson('practice', { health, energy, attempts });
  },
  'practice-item': practiceItem,
  'practice-play': playPracticeFight,
  'practice-retry'() {
    if (!state.lesson?.result) return;
    const record = state.lesson.record;
    const { health, energy, attempts } = state.lesson;
    state.lesson = state.lessons.practice = { ...createLesson('practice', { health, energy, attempts }), record };
  },
  'leave-tutorial': leaveTutorial,
  'tutorial-next': tutorialNext,
  'tutorial-back': tutorialBack,
  'retry-tutorial'() {
    if (!state.tutorialReturn) return;
    leaveTutorial();
    startTutorial();
    setTutorialStep('items');
  },
  'draft-pick'(id) {
    if (state.draftSelection.delete(id)) return;
    if (state.draftSelection.size < MAX_RUNES && state.draftChoices.some(item => item.id === id)) state.draftSelection.add(id);
  },
  'start-run': startRun,
  inspect(index) {
    const enemy = state.enemies[index];
    document.querySelector('#enemy-info-title').textContent = enemy.name;
    const showPreview = state.tutorialReturn && Number(index) === state.room && state.screen === 'prepare';
    document.querySelector('#enemy-info-stats').innerHTML = showPreview ? enemyStats(enemy, selection(), hero()) : enemyStats(enemy);
    enemyInfo.showModal();
  },
  rune(id) {
    if (state.selected.delete(id)) return;
    const rune = state.runes.find(item => item.id === id);
    if (state.spent.has(id) || loadoutSlots(selection()) + loadoutSlots([rune]) > RUNE_SLOTS) return;
    if (loadoutCost(selection()) + rune.cost <= state.energy) state.selected.add(id);
  },
  tab(value) {
    if (state.tutorialReturn && !state.lesson && state.screen === 'prepare') {
      setTutorialStep(value === 'methods' ? 'search' : 'forecast');
    }
  },
  'trace-back'() { state.traceStep--; },
  'trace-next'() { state.traceStep++; },
  'apply-local'() {
    if (!state.tutorialReturn || state.lesson || state.screen !== 'prepare') return;
    state.selected = new Set(currentSearch().best.runes.map(rune => rune.id));
  },
  'apply-plan'() {
    if (!state.tutorialReturn || state.lesson || state.screen !== 'prepare') return;
    const plan = currentPlan();
    const chosen = plan.openings.find(option => option.mask === state.planMask) ?? plan.best;
    state.selected = new Set(chosen.runes.map(rune => rune.id));
  },
  'plan-option'(value) { state.planMask = Number(value); },
  fight: resolveFight,
  advance,
  review() {
    if (state.tutorialReturn || replayPlaying || state.screen !== 'result' || state.last?.won !== false) return;
    state.review ??= analyzeDefeat(state.sectorLog);
    state.screen = 'review';
  },
  'review-plan'() {
    if (state.screen === 'review' && state.review.differs) state.review.fromStart = !state.review.fromStart;
  },
  'close-review'() {
    if (state.screen === 'review') state.screen = 'result';
  },
  retry() { reset(state.seed); },
  'stat-pick'(id) {
    state.statPick = id;
    if (state.offers.length) state.rewardStep = 2;
    else {
      state.camp ??= prepareCamp(state, undefined, slotCapacity(state.sector + 1));
      state.rewardStep = 3;
    }
    if (state.tutorialReturn) setTutorialStep('item-reward');
  },
  'reward-pick'(id) {
    const rune = state.offers.find(offer => offer.id === id);
    if (!rune) return;
    if (state.runePick !== id || !state.camp) state.camp = prepareCamp(state, rune, slotCapacity(state.sector + 1));
    state.runePick = id;
    state.campMode = 'equipment';
    state.campSelection = null;
    state.rewardStep = 3;
    if (state.tutorialReturn) setTutorialStep('slots');
  },
  'reward-back'() {
    state.rewardStep = state.rewardStep === 3 && state.offers.length ? 2 : 1;
    if (state.tutorialReturn) setTutorialStep(state.rewardStep === 1 ? 'stat-reward' : 'item-reward');
  },
  'camp-mode'(mode) {
    state.campMode = mode;
    state.campSelection = null;
    if (state.tutorialReturn) {
      if (mode === 'forge') setTutorialStep('forge');
      else if (currentTutorialStep().id === 'forge') setTutorialStep('slots');
    }
  },
  'camp-select'(id) {
    const target = { zone: 'pack', id };
    if (state.campSelection?.zone === 'slot') moveSelection(target);
    else state.campSelection = sameLocation(state.campSelection, target) ? null : target;
  },
  'camp-slot'(index) {
    const target = { zone: 'slot', index: Number(index) };
    if (sameLocation(state.campSelection, target)) state.campSelection = null;
    else if (state.campSelection) moveSelection(target);
    else if (campRuneAt(state.camp, target)) state.campSelection = target;
  },
  'camp-stow'() { moveSelection({ zone: 'pack' }); },
  'recipe-pick'(id) {
    const recipe = recipes.find(entry => entry.rune.id === id);
    state.camp = forgeInCamp(state.camp, recipe);
    state.campSelection = null;
    if (equippedCount(state.camp) < state.camp.runes.length) {
      state.campMode = 'equipment';
      if (state.tutorialReturn) setTutorialStep('descend');
    }
  },
  'next-sector': nextSector,
};

app.addEventListener('change', async event => {
  if (event.target.id !== 'practice-report' || state.lesson?.mode !== 'practice') return;
  const output = app.querySelector('#practice-verdict');
  const file = event.target.files[0];
  if (!file) return;
  output.textContent = '';
  try {
    if (file.size > 256_000) throw new Error('Файл отчёта слишком большой.');
    const parsed = JSON.parse(await file.text());
    if (event.target.files[0] !== file || !output.isConnected) return;
    const result = verifyPracticeReport(state.lesson, parsed);
    state.lesson.attempts.push({ source: 'Импорт', scenarioId: state.lesson.scenarioId, ...result });
    render();
    app.querySelector('#practice-report').closest('details').open = true;
    app.querySelector('#practice-verdict').textContent = `Проверено. ${result.wins} из 3 побед, ${result.hp} HP, ${result.energy} заряда.`;
  } catch (error) {
    if (event.target.files[0] !== file || !output.isConnected) return;
    output.textContent = error instanceof SyntaxError ? 'Файл должен содержать корректный JSON.' : error.message;
  }
});

app.addEventListener('click', event => {
  const target = event.target.closest('button[data-action]');
  if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true') return;
  if (suppressCampClick && target.matches('[data-camp-zone]')) return;
  const action = target.dataset.action;
  if (action === 'lesson-report') {
    reportDownload(state.lesson);
    return;
  }
  if (action === 'skip-replay') {
    finishReplay();
    return;
  }
  if (action === 'replay') {
    render(target, true);
    playReplay();
    app.querySelector('[data-action="skip-replay"]').focus({ preventScroll: true });
    return;
  }
  if (action === 'open-backpack') {
    openBackpack();
    return;
  }
  const planScroll = app.querySelector('.plans')?.scrollTop;
  const previousFrontScreen = frontScreen;
  const tutorialIndex = state.tutorialIndex;
  actions[action](target.dataset.value);
  if (action === 'inspect') return;
  const animateBattle = action === 'fight' && state.screen === 'result';
  render(target, animateBattle);
  if (animateBattle) playReplay();
  if (action === 'review' || action === 'close-review') {
    focusScreenHeading();
    if (action === 'close-review') app.querySelector('[data-action="review"]')?.focus();
    return;
  }
  if (['lesson', 'practice-play', 'practice-retry', 'example-pick'].includes(action)) {
    focusScreenHeading();
    if (!state.lesson) focusTutorialStep();
    return;
  }
  if (action === 'plan-option') app.querySelector('.plans').scrollTop = planScroll;
  if (state.tutorialReturn && state.tutorialIndex !== tutorialIndex) {
    focusTutorialStep();
    return;
  }
  if (frontScreen !== previousFrontScreen || (tutorialIndex !== undefined && !state.tutorialReturn)) {
    focusScreenHeading();
    return;
  }
  if (state.screen === 'reward' && ['advance', 'stat-pick', 'reward-pick', 'reward-back'].includes(action)) {
    app.querySelector('[data-reward-heading]')?.focus();
    return;
  }
  if (action === 'camp-select' && state.campSelection) app.querySelector('[data-action="camp-slot"]:not([aria-disabled])')?.focus();
  if (action === 'recipe-pick' && state.campMode === 'equipment') app.querySelector('.inventory-pack button')?.focus();
  if (['start-run', 'next-sector', 'advance', 'retry'].includes(action) && ['prepare', 'draft'].includes(state.screen)) {
    focusScreenHeading();
    return;
  }
  if (action === 'fight') {
    app.querySelector('[data-action="fight"], [data-action="skip-replay"], .outcome .button.primary')?.focus({ preventScroll: true });
  }
});

app.addEventListener('keydown', event => {
  if (!event.target.matches('[role="tab"][data-action="camp-mode"]')) return;
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const mode = event.key === 'Home' ? 'equipment' : event.key === 'End' ? 'forge'
    : state.campMode === 'equipment' ? 'forge' : 'equipment';
  actions['camp-mode'](mode);
  render();
  app.querySelector('[role="tab"][aria-selected="true"]')?.focus();
});

function readCampLocation(tile) {
  return tile.dataset.campZone === 'slot' ? { zone: 'slot', index: Number(tile.dataset.value) }
    : { zone: 'pack', id: tile.dataset.value };
}

function highlightCampDrop(tile) {
  if (tile === dropHighlight) return;
  dropHighlight?.classList.remove('camp-drop-target');
  dropHighlight = tile;
  dropHighlight?.classList.add('camp-drop-target');
}

function clearCampDrag() {
  campPointer?.tile.classList.remove('camp-drag-source');
  campPointer?.ghost?.remove();
  campPointer = null;
  highlightCampDrop(null);
}

app.addEventListener('pointerdown', event => {
  const tile = event.target.closest('[data-camp-rune]');
  if (event.button !== 0 || !tile || !state.camp || campPointer) return;
  if (event.pointerType === 'touch' && !event.target.closest('.inventory-grip')) return;
  campPointer = { id: event.pointerId, source: readCampLocation(tile), tile, x: event.clientX, y: event.clientY };
});

app.addEventListener('pointermove', event => {
  if (event.pointerId !== campPointer?.id) return;
  if (!campPointer.ghost) {
    if (Math.hypot(event.clientX - campPointer.x, event.clientY - campPointer.y) < 6) return;
    const rune = campRuneAt(state.camp, campPointer.source);
    if (!rune) {
      clearCampDrag();
      return;
    }
    const ghost = document.createElement('div');
    ghost.className = 'inventory-ghost';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.innerHTML = sprite(rune.id) + `<strong>${rune.name}</strong>`;
    document.body.append(ghost);
    campPointer.ghost = ghost;
    campPointer.tile.classList.add('camp-drag-source');
    campPointer.tile.setPointerCapture(event.pointerId);
  }
  event.preventDefault();
  campPointer.ghost.style.transform = `translate(${event.clientX + 13}px, ${event.clientY + 13}px)`;
  const tile = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-camp-zone]');
  highlightCampDrop(tile && !sameLocation(campPointer.source, readCampLocation(tile)) ? tile : null);
});

window.addEventListener('pointerup', event => {
  if (event.pointerId !== campPointer?.id) return;
  if (campPointer.ghost) {
    suppressCampClick = true;
    setTimeout(() => { suppressCampClick = false; }, 0);
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-camp-zone]');
    if (target && state.camp) {
      state.camp = moveCampRune(state.camp, campPointer.source, readCampLocation(target));
      state.campSelection = null;
      clearCampDrag();
      render();
      return;
    }
  }
  clearCampDrag();
});

window.addEventListener('pointercancel', clearCampDrag);
window.addEventListener('blur', clearCampDrag);

app.addEventListener('input', event => {
  if (event.target.id !== 'charge-limit') return;
  state.limit = Number(event.target.value);
  state.traceStep = 0;
  searchCache = null;
  // Keep the live slider mounted so dragging and keyboard repeats continue to work.
  const existing = event.target;
  const label = app.querySelector('.limit-label strong');
  label.innerHTML = chargeAmount(state.limit);
  const replacement = document.createElement('template');
  replacement.innerHTML = methodsPanel();
  for (const selector of ['.methods section:first-child .method-result', '.trace']) {
    app.querySelector(selector).replaceWith(replacement.content.querySelector(selector));
  }
  existing.setAttribute('aria-valuetext', state.limit + ' заряда');
});

tutorialTab.addEventListener('click', () => {
  if (state.tutorialReturn) leaveTutorial();
  else startTutorial();
  render();
  if (state.tutorialReturn) focusTutorialStep();
  else focusScreenHeading();
});
const referenceActions = {
  rules() {
    document.querySelector('#rules-content').innerHTML = rulesContent();
    help.showModal();
  },
  glossary() {
    renderGlossary();
    glossary.scrollTop = 0;
    glossary.showModal();
  },
  forge() {
    document.querySelector('#forge-legend').innerHTML = recipesLegend();
    document.querySelector('#forge-recipes').innerHTML = recipeCards(visibleGear());
    forgeBook.showModal();
  },
};
document.addEventListener('click', event => {
  const reference = event.target.closest('button[data-reference]')?.dataset.reference;
  if (reference) referenceActions[reference]();
});
document.querySelector('#glossary-search').addEventListener('input', () => {
  glossary.scrollTop = 0;
  renderGlossary();
});
document.querySelector('#glossary-tabs').addEventListener('click', event => {
  const tab = event.target.closest('button[data-section]');
  if (tab) selectGlossarySection(tab.dataset.section);
});
document.querySelector('#glossary-tabs').addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const items = event.key === 'Home' || (event.key !== 'End' && glossarySection === 'monsters');
  selectGlossarySection(items ? 'items' : 'monsters', true);
});
document.querySelector('#home-link').addEventListener('click', event => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  leaveTutorial();
  frontScreen = 'title';
  render();
  focusScreenHeading();
});
initAudio(document.querySelector('#sound-toggle'));
document.querySelector('#new-run').addEventListener('click', () => {
  reset();
  render();
  focusScreenHeading();
});
reset();
render();
