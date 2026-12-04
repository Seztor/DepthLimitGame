import { combinedPiercing, effectiveResistance, findLoadout, planRoute, previewFight, runeDamage, RUNE_SLOTS, traceFight } from './optimization.mjs';
import { initAudio, playBattleSound, setBattleMix } from './audio.mjs';

const MAX_RUNES = 6;
const INITIAL_WIN_RATE = 0.20;

const initialRunes = [
  { id: 'heavy', name: 'Тяжёлый удар', type: 'physical', cost: 4, power: 29 },
  { id: 'spark', name: 'Искра', type: 'magic', cost: 3, power: 18 },
  { id: 'seal', name: 'Каменная печать', type: 'shield', cost: 2, power: 6 },
  { id: 'lance', name: 'Выпад', type: 'physical', cost: 1, power: 11 },
  { id: 'stance', name: 'Стальной наруч', type: 'guard', cost: 2, power: 3 },
  { id: 'echo', name: 'Эхо', type: 'magic', cost: 1, power: 8 },
];

const rewards = [
  { id: 'shatter', name: 'Разлом', type: 'physical', cost: 3, power: 23 },
  { id: 'nova', name: 'Сверхновая', type: 'magic', cost: 4, power: 30, opening: 8 },
  { id: 'scythe', name: 'Жнец', type: 'physical', cost: 4, power: 22, pierce: 10 },
  { id: 'rift', name: 'Разрез', type: 'physical', cost: 2, power: 13, pierce: 25 },
  { id: 'veil', name: 'Шёпот', type: 'magic', cost: 2, power: 14, pierce: 15 },
  { id: 'needle', name: 'Бронебойная игла', type: 'physical', cost: 1, power: 8, pierce: 15 },
  { id: 'arc', name: 'Грозовая дуга', type: 'magic', cost: 3, power: 14, pierce: 25 },
  { id: 'ash', name: 'Тлеющий уголь', type: 'magic', cost: 1, power: 6, pierce: 25 },
  { id: 'forge', name: 'Кузнечный молот', type: 'physical', cost: 5, power: 47, guard: 1 },
  { id: 'aegis', name: 'Эгида', type: 'shield', cost: 3, power: 8 },
  { id: 'mail', name: 'Кольчуга', type: 'guard', cost: 3, power: 4 },
  { id: 'amulet', name: 'Охранный амулет', type: 'shield', cost: 1, power: 3 },
  { id: 'sabre', name: 'Зубчатый клинок', type: 'physical', cost: 2, power: 14, pierce: 20 },
  { id: 'glass-dagger', name: 'Стеклянный кинжал', type: 'physical', cost: 2, power: 9, opening: 10 },
  { id: 'frost', name: 'Ледяное ядро', type: 'magic', cost: 3, power: 13, shield: 6 },
  { id: 'sunstone', name: 'Солнечный камень', type: 'magic', cost: 2, power: 14, opening: 5 },
  { id: 'bark', name: 'Древесный щит', type: 'shield', cost: 2, power: 4, guard: 1 },
  { id: 'prism', name: 'Лунная призма', type: 'magic', cost: 2, power: 11, pierce: 30 },
  { id: 'mirror', name: 'Зеркальный щит', type: 'shield', cost: 4, power: 7, stun: true },
  { id: 'hourglass', name: 'Песочные часы', type: 'magic', cost: 3, power: 8, opening: 12, pierce: 10 },
];

const recipes = [
  {
    parts: ['aegis', 'mail'],
    rune: { id: 'bastion', name: 'Бастион', type: 'shield', cost: 4, power: 10, guard: 4 },
  },
  {
    parts: ['heavy', 'rift'],
    rune: { id: 'crusher', name: 'Крушитель', type: 'physical', cost: 5, power: 31, pierce: 30 },
  },
  {
    parts: ['spark', 'arc'],
    rune: { id: 'thunder', name: 'Громовой захват', type: 'magic', cost: 5, power: 16, pierce: 15, stun: true },
  },
  {
    parts: ['lance', 'needle'],
    rune: { id: 'ambush', name: 'Засада', type: 'physical', cost: 2, power: 11, pierce: 15, opening: 8 },
  },
  {
    parts: ['echo', 'amulet'],
    rune: { id: 'echo-ward', name: 'Эхо-оберег', type: 'magic', cost: 2, power: 9, shield: 3 },
  },
  {
    parts: ['shatter', 'mail'],
    rune: { id: 'iron-guard', name: 'Железный отпор', type: 'physical', cost: 4, power: 20, pierce: 10, guard: 3 },
  },
  {
    parts: ['veil', 'ash'],
    rune: { id: 'void-seal', name: 'Клеймо пустоты', type: 'magic', cost: 3, power: 16, pierce: 25, opening: 8 },
  },
  {
    parts: ['sabre', 'needle'],
    rune: { id: 'shellbreaker', name: 'Панциререз', type: 'physical', cost: 3, power: 19, pierce: 30, opening: 5 },
  },
  {
    parts: ['frost', 'bark'],
    rune: { id: 'ice-wall', name: 'Ледяная стена', type: 'magic', cost: 4, power: 18, shield: 6, guard: 2 },
  },
  {
    parts: ['sunstone', 'prism'],
    rune: { id: 'eclipse', name: 'Затмение', type: 'magic', cost: 4, power: 19, pierce: 30, opening: 12 },
  },
  {
    parts: ['glass-dagger', 'scythe'],
    rune: { id: 'glass-scythe', name: 'Осколочная коса', type: 'physical', cost: 4, power: 20, pierce: 10, opening: 14 },
  },
];

const runePool = [...initialRunes, ...rewards];
const runeNames = new Map(runePool.map(rune => [rune.id, rune.name]));
const starterItemIds = new Set([
  ...initialRunes.map(item => item.id), 'shatter', 'rift', 'needle', 'sabre', 'glass-dagger',
  'veil', 'arc', 'ash', 'frost', 'sunstone', 'prism', 'bark', 'amulet',
]);

function recipeAvailable(recipe, runes) {
  const ids = new Set(runes.map(rune => rune.id));
  return !ids.has(recipe.rune.id) && recipe.parts.every(part => ids.has(part));
}

function allOwnedRunes(gear) {
  return [...gear.runes.filter(Boolean), ...gear.backpack];
}

function equippedCount(gear) {
  return gear.runes.filter(Boolean).length;
}

function prepareCamp(gear, incoming) {
  const runes = Array.from({ length: MAX_RUNES }, (_, index) => gear.runes[index] ?? null);
  return { runes, backpack: incoming ? [...gear.backpack, incoming] : [...gear.backpack], forged: '' };
}

function equipFromBackpack(gear, id, index) {
  const incoming = gear.backpack.find(rune => rune.id === id);
  if (!incoming || !Number.isInteger(index) || index < 0 || index >= MAX_RUNES) return gear;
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
    if (!Number.isInteger(target.index) || target.index < 0 || target.index >= MAX_RUNES) return gear;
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
  if (gear.forged || !recipe || !recipeAvailable(recipe, allOwnedRunes(gear))) return gear;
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
  { name: 'Угольная гончая', trait: 'Нарастающий урон', art: 'hound', hp: 32, attack: 4, armor: 10, ward: 35, ramp: 2 },
  { name: 'Хрустальный василиск', trait: 'Панцирь и сильная контратака', art: 'basilisk', hp: 33, attack: 5, armor: 53, ward: -10, plating: 5, ambush: 4 },
  { name: 'Склеповый маг', trait: 'Барьер поглощает урон', art: 'crypt-mage', hp: 38, attack: 6, armor: -10, ward: 58, barrier: 14 },
  { name: 'Костяной комендант', trait: 'Контратака через удар', art: 'bone-commander', hp: 41, attack: 14, armor: 30, ward: 24, counterInterval: 2 },
  { name: 'Пещерная химера', trait: 'Регенерация и ярость', art: 'chimera', hp: 40, attack: 5, armor: 18, ward: 12, renewal: 9, ramp: 2 },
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
  { id: 'items', phase: 'prepare', target: '.loadout', title: 'Предметы на бой', text: 'Выбери до двух предметов. Число рядом с молнией показывает стоимость. Сравни «Тяжёлый удар» с «Искрой» или «Бронебойной иглой». Каменная печать поглощает часть первой контратаки.', requiresSelection: true },
  { id: 'forecast', phase: 'prepare', target: '.forecast', title: 'Прогноз боя', text: 'Здесь видны урон, число ударов, потери здоровья и остаток заряда. Прогноз обновляется, когда ты меняешь набор.' },
  { id: 'search', phase: 'prepare', target: '.methods section:first-child', title: 'Ветви и границы', text: 'Метод подбирает набор с наименьшими потерями для одного боя. Измени лимит заряда или нажми «Шаг», чтобы увидеть ход поиска.', tab: 'methods' },
  { id: 'bellman', phase: 'prepare', target: '.methods section:last-child', title: 'План Беллмана', text: 'Этот метод распределяет предметы и заряд между оставшимися встречами. В пробном бою расчёт охватывает только голема.', tab: 'methods' },
  { id: 'fight', phase: 'prepare', target: '.battle-button', title: 'Начало боя', text: 'Проверь свой набор и нажми «Начать бой». Герой атакует первым. Использованные предметы больше не доступны в этой секции.', wait: true },
  { id: 'replay', phase: 'result', target: '[data-replay]', title: 'Ход боя', text: 'Здесь видны атаки, контратаки, потери здоровья и сработавшие эффекты. Кнопка «Повтор боя» запускает воспроизведение ещё раз.' },
  { id: 'summary', phase: 'result', target: '.battle-numbers', title: 'Итог боя', text: 'Под записью боя указаны потери здоровья и потраченный заряд. Дальше можно попробовать другой набор или посмотреть, что происходит после секции.', nextLabel: 'К наградам' },
  { id: 'stat-reward', phase: 'stat', target: '.reward-stats', title: 'Улучшение героя', text: 'После победы над всеми врагами секции выбери одну характеристику. На карточке указано, какие показатели изменятся. Для примера выбери любое улучшение.', wait: true },
  { id: 'item-reward', phase: 'offer', target: '.reward-offers', title: 'Предмет в награду', text: 'Выбери один предмет. Он попадёт в рюкзак, а все показанные варианты исчезнут из пула наград этого похода.', wait: true },
  { id: 'slots', phase: 'camp', target: '.inventory-equipped', title: 'Шесть боевых слотов', text: 'В следующий бой можно взять предметы из этих слотов. Перетащи карточку в другой слот или выбери её и нажми место назначения.', campMode: 'equipment' },
  { id: 'pack', phase: 'camp', target: '.inventory-pack-zone', title: 'Предметы в рюкзаке', text: 'Запасные предметы остаются здесь. Попробуй перетащить награду в боевой слот: прежний предмет переместится в рюкзак.', campMode: 'equipment' },
  { id: 'forge', phase: 'camp', target: '#camp-forge-panel', title: 'Кузница', text: 'За секцию можно собрать один предмет из двух компонентов. Линии показывают, из чего получается результат. Попробуй собрать доступный рецепт.', campMode: 'forge' },
  { id: 'descend', phase: 'camp', target: '.camp-finish', title: 'Переход к следующей секции', text: 'Заполни все шесть слотов. В походе эта кнопка открывает следующую секцию и восстанавливает заряд. Сейчас она завершит обучение.', campMode: 'equipment', wait: true },
];

const attributes = [
  { id: 'strength', name: 'Сила', icon: 'strength', bonuses: [['health', 'Макс. HP +6'], ['healing', 'Лечение +2'], ['guard', 'Снижение урона +1 за два очка']] },
  { id: 'agility', name: 'Ловкость', icon: 'agility', bonuses: [['physical-damage', 'Физический урон +3'], ['armor-penetration', 'Пробитие брони +2', 'Стакается с предметами по закону убывающей полезности, максимум 15']] },
  { id: 'intellect', name: 'Интеллект', icon: 'intellect', bonuses: [['magic-damage', 'Магический урон +3'], ['magic-penetration', 'Магическое пробитие +2', 'Стакается с предметами по закону убывающей полезности, максимум 15']] },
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
  const roster = shuffled(creatures, seed ^ Math.imul(sector, 0x85ebca6b)).slice(0, 3);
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
  return Math.max(0.04, INITIAL_WIN_RATE - (sector - 1) * 0.012);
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
    const plan = planRoute({ hero: heroStats, enemies, runes, health, energy, countRoutes: true });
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
  if (state.runes.length === MAX_RUNES) prepareSector();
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
    state.runes = [...tutorialItems, ...runePool.filter(item => ['lance', 'echo'].includes(item.id))];
    state.offers = runePool.filter(item => ['rift', 'bark', 'frost'].includes(item.id));
  }
  setTutorialStep(tutorialSteps[state.tutorialIndex + 1].id);
}

function tutorialBack() {
  const previous = tutorialSteps[state.tutorialIndex - 1];
  if (previous?.phase === currentTutorialStep().phase) setTutorialStep(previous.id);
}

function hero() {
  const strength = state.stats.strength - 1;
  const agility = state.stats.agility - 1;
  return {
    maxHp: 28 + strength * 6,
    recovery: 10 + strength * 2,
    guard: Math.floor(strength / 2),
    physical: 7 + agility * 3,
    pierce: Math.min(15, agility * 2),
    magic: 7 + (state.stats.intellect - 1) * 3,
    magicPierce: Math.min(15, (state.stats.intellect - 1) * 2),
  };
}

function currentEnemy() {
  return state.enemies[state.room];
}

function selection() {
  return state.runes.filter(rune => state.selected.has(rune.id));
}

function availableRunes() {
  return state.runes.filter(rune => !state.spent.has(rune.id));
}

function currentPlan() {
  if (!planCache) {
    planCache = planRoute({
      hero: hero(), enemies: state.enemies.slice(state.room), runes: availableRunes(),
      health: state.health, energy: state.energy, countRoutes: true,
    });
  }
  return planCache;
}

function currentSearch() {
  if (!searchCache) searchCache = findLoadout(availableRunes(), hero(), currentEnemy(), state.limit, false, true);
  return searchCache;
}

function meter(value, max, theme) {
  return `<div class="meter ${theme}" aria-hidden="true"><span style="width:${100 * value / max}%"></span></div>`;
}

function heroPanel() {
  const { maxHp, physical, magic, guard, pierce, magicPierce, recovery } = hero();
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
        ${attributes.map(attribute => `<div><dt>${sprite(attribute.icon)}${attribute.name}</dt><dd>${state.stats[attribute.id]}</dd></div>`).join('')}
      </dl>
      <h3 class="bonus-title">Боевые показатели</h3>
      <dl class="hero-bonuses">
        ${[
          ['physical-damage', 'Физический урон', physical], ['magic-damage', 'Магический урон', magic],
          ['healing', 'Лечение в лагере', recovery + ' HP'], ['guard', 'Снижение урона', guard + ' HP', 'За каждую полученную контратаку'],
          ['armor-penetration', 'Пробитие брони', pierce + '%', 'Стакается с пробитием предметов по закону убывающей полезности'],
          ['magic-penetration', 'Магическое пробитие', magicPierce + '%', 'Стакается с пробитием предметов по закону убывающей полезности'],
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
      <div class="enemy-title">${state.tutorialReturn ? '' : `<p>Бой ${state.room + 1} из ${state.enemies.length}</p>`}<h2>${enemy.name}</h2></div>
    </div>
    ${enemyStats(enemy, selection(), hero())}
  </section>`;
}

function runeDetail(rune, enemy, sharedPiercing) {
  if (rune.type === 'shield') return `Щит поглощает до ${rune.power} HP от первой полученной контратаки`;
  if (rune.type === 'guard') return `Снижает урон каждой контратаки на ${rune.power} HP`;
  const damage = enemy ? number.format(runeDamage(rune, enemy, rune.power, sharedPiercing) / 100) : rune.power;
  return `${damageType[rune.type]} урон ${damage}`;
}

function runeTraitDetails(rune, enemy, sharedPiercing) {
  const traits = [];
  if (rune.pierce) {
    const physical = rune.type === 'physical';
    traits.push([physical ? 'armor-penetration' : 'magic-penetration', `${physical ? 'Пробитие брони' : 'Магическое пробитие'} ${rune.pierce}%`,
      sharedPiercing !== undefined
        ? `С учётом базового и выбранных источников общее пробитие составляет ${number.format(sharedPiercing)}%`
        : `Вычитает ${rune.pierce} из ${physical ? 'брони' : 'магического сопротивления'} врага для этого предмета`]);
  }
  if (rune.opening) {
    const opening = enemy ? number.format(runeDamage(rune, enemy, rune.opening, sharedPiercing) / 100) : rune.opening;
    traits.push(['opening', `Первый удар +${opening}`, `Первый удар наносит на ${opening} больше урона`]);
  }
  if (rune.stun) traits.push(['stun', 'Оглушение', 'Отменяет первую контратаку']);
  if (rune.shield) traits.push(['shield', `Щит ${rune.shield}`, `Щит до ${rune.shield} HP от первой полученной контратаки`]);
  if (rune.guard) traits.push(['guard', `Снижение урона ${rune.guard}`, `Снижает урон каждой контратаки на ${rune.guard} HP`]);
  return traits;
}

function runeTraits(rune, enemy, sharedPiercing) {
  return runeTraitDetails(rune, enemy, sharedPiercing).map(args => chip(...args)).join('');
}

function runePrimary(rune, enemy, sharedPiercing) {
  const description = runeDetail(rune, enemy, sharedPiercing);
  if (rune.type === 'shield') return chip('shield', `Щит ${rune.power}`, description);
  if (rune.type === 'guard') return chip('guard', `Снижение урона ${rune.power}`, description);
  const damage = enemy ? number.format(runeDamage(rune, enemy, rune.power, sharedPiercing) / 100) : rune.power;
  return chip(rune.type === 'physical' ? 'physical-damage' : 'magic-damage', `${damage} ${rune.type === 'physical' ? 'физ.' : 'маг.'}`, description);
}

function glossaryEffects(effects) {
  if (!effects.length) return '';
  return `<ul class="glossary-effects">${effects.map(([icon, label, description]) =>
    `<li>${chip(icon, label)}<span>${description}</span></li>`
  ).join('')}</ul>`;
}

function glossaryItem(item) {
  const recipe = recipes.find(entry => entry.rune.id === item.id);
  const products = recipes.filter(entry => entry.parts.includes(item.id));
  const source = recipe ? 'Кузница' : starterItemIds.has(item.id) ? 'Стартовая подборка или награда' : 'Награда за секцию';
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

function runeCard(rune, { active, disabled = false, spent = false, action, enemy, sharedPiercing }) {
  const fused = recipes.some(recipe => recipe.rune.id === rune.id);
  return `<button class="rune ${rune.type}${spent ? ' spent' : ''}" type="button" data-action="${action}" data-value="${rune.id}" aria-pressed="${active}" ${disabled ? 'disabled' : ''}>
    <span class="rune-top">${sprite(rune.id, 'rune-art')}<span class="rune-meta"><span class="rune-cost">${chargeAmount(rune.cost)}</span>${fused ? '<span class="rune-combo">Комбо</span>' : ''}</span></span>
    <strong>${rune.name}</strong>
    ${spent ? '<small>Использован</small>' : `<span class="effect-row rune-effects">${runePrimary(rune, enemy, sharedPiercing)}${runeTraits(rune, enemy, sharedPiercing)}</span>`}
  </button>`;
}

function runePanel(enemy, fight) {
  const chosen = selection();
  const stats = hero();
  const cards = state.runes.map(rune => {
    const active = state.selected.has(rune.id);
    const spent = state.spent.has(rune.id);
    const unavailable = fight.cost + rune.cost > state.energy || state.selected.size >= RUNE_SLOTS;
    const preview = active ? chosen : chosen.length < RUNE_SLOTS ? [...chosen, rune] : [rune];
    const physicalPierce = combinedPiercing(stats.pierce, preview, 'physical');
    const magicPierce = combinedPiercing(stats.magicPierce, preview, 'magic');
    return runeCard(rune, {
      active, spent, action: 'rune', enemy,
      sharedPiercing: rune.type === 'physical' ? physicalPierce : rune.type === 'magic' ? magicPierce : undefined,
      disabled: spent || (!active && unavailable),
    });
  }).join('');
  return `<section class="panel panel-pad loadout${state.tutorialReturn ? ' tutorial-loadout' : ''}">
    <div class="section-heading"><h2>Предметы на бой</h2><span class="charge-spend">${chargeAmount(fight.cost + ' / ' + state.energy + ' заряда')}</span></div>
    <p class="loadout-rule"><span>${state.selected.size === RUNE_SLOTS ? 'Сними предмет, чтобы выбрать другой' : 'Можно взять до двух предметов'}</span><strong>Выбрано ${state.selected.size} / ${RUNE_SLOTS}</strong></p>
    <div class="rune-grid">${cards}</div>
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
    { icon: 'hero', title: 'Обучение', description: 'Пробный бой с Каменным големом и знакомство с лагерем.', control: 'data-action="start-tutorial"' },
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
    return item ? `<button class="draft-slot" data-action="draft-pick" data-value="${item.id}" aria-label="Убрать ${item.name}">${sprite(item.id)}</button>`
      : '<span class="draft-slot draft-empty" aria-hidden="true">+</span>';
  }).join('');
  return `<section class="panel panel-pad draft-panel">
    <div class="section-heading"><h1 tabindex="-1">Стартовый набор</h1><span class="charge-spend">${equipped.length} / ${MAX_RUNES}</span></div>
    <p class="muted">Выбери шесть предметов из этой подборки.</p>
    <div class="draft-bar" aria-label="Выбранные предметы">${slots}</div>
    <div class="rune-grid draft-grid">${state.draftChoices.map(item => runeCard(item, {
      active: state.draftSelection.has(item.id), action: 'draft-pick',
      disabled: equipped.length === MAX_RUNES && !state.draftSelection.has(item.id),
    })).join('')}</div>
    <button class="button primary draft-confirm" data-action="start-run" ${equipped.length === MAX_RUNES ? '' : 'disabled'}>Начать поход</button>
  </section>`;
}

function forecastPanel(fight) {
  const remaining = Math.max(0, state.health - fight.loss);
  return `<div class="panel-pad forecast">
    <p class="caption">Урон за удар</p>
    <div class="damage-number">${fight.damage}</div>
    <dl class="forecast-values">
      ${fight.firstDamage !== fight.damage ? `<div><dt class="stat-label">${sprite('opening')}Первый удар</dt><dd class="warm">${fight.firstDamage}</dd></div>` : ''}
      <div><dt class="stat-label">${sprite('strike')}Ударов до победы</dt><dd>${fight.rounds}</dd></div>
      <div><dt class="stat-label">${sprite('counter')}Входящий урон</dt><dd>${fight.loss} HP</dd></div>
      <div><dt class="stat-label">${sprite('health')}Здоровье после боя</dt><dd class="${remaining ? 'good' : 'danger'}">${remaining} HP</dd></div>
      <div><dt class="stat-label">${sprite('charge')}Останется заряда</dt><dd class="warm">${state.energy - fight.cost}</dd></div>
    </dl>
    ${fight.absorbed || fight.stunned ? `<div class="effect-row forecast-effects">${fight.stunned ? chip('stun', 'Контратака отменена') : ''}${fight.absorbed ? chip('block', `Поглощено ${fight.absorbed} HP`) : ''}</div>` : ''}
    ${remaining ? '' : '<p class="danger warning">Герой погибнет с этим набором.</p>'}
    <button class="button primary battle-button" data-action="fight" ${state.tutorialReturn && currentTutorialStep().id !== 'fight' ? 'disabled title="Дойди до шага «Начало боя»"' : ''}>Начать бой <span aria-hidden="true">✦</span></button>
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
      <p class="muted">Найди набор с наименьшими потерями HP. При равных потерях метод предпочитает меньше ударов, меньшую трату и больший урон. Оценка допускает дробные доли предметов и даёт каждой группе эффектов весь оставшийся заряд.</p>
      <label class="limit-label" for="charge-limit">Лимит на бой <strong>${chargeAmount(state.limit)}</strong></label>
      <input id="charge-limit" data-action="limit" type="range" min="0" max="${state.energy || 1}" value="${state.limit}" ${state.energy ? '' : 'disabled'}>
      <p class="method-result"><strong class="metric-row"><span>Потери ${search.best.loss} HP</span><span>Урон за удар ${search.best.damage}</span></strong><small>${suggested.map(rune => rune.name).join(', ') || 'Пустой набор'}</small></p>
      <div class="trace">
        <p><strong>${step.move}</strong><small>${step.note}</small></p>
        <p class="trace-metadata metric-row">${chargeAmount(step.cost)}<span>${step.bound === undefined ? 'Вне бюджета' : 'Потери не меньше ' + step.bound.loss + ' HP'}</span></p>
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
      <p class="muted">Сравни планы на секцию. Каждый предмет можно использовать только в одном бою секции.</p>
      <p class="method-result"><strong>${percentage}% победных раскладок</strong><small>${plan.winningRoutes} из ${plan.totalRoutes} возможных на оставшиеся бои</small>${state.room === 0 && !state.tutorialReturn ? `<small>Минимум для этой секции ${number.format(100 * targetWinRate(state.sector))}%</small>` : ''}</p>
      <div class="plans" tabindex="0" aria-label="Варианты расхода заряда">
        <table>
          <thead><tr><th>Первый набор</th><th>Победы</th><th>HP</th></tr></thead>
          <tbody>${plan.openings.map(option => `<tr class="${option === plan.best ? 'best' : ''}"><td><button class="plan-option metric-row" data-action="plan-option" data-value="${option.mask}" aria-pressed="${option === chosenPlan}"><span>${option.runes.map(rune => rune.name).join(' + ') || 'Базовая атака'}</span>${chargeAmount(option.cost)}</button></td><td>${option.wins}</td><td>${option.hp}</td></tr>`).join('')}</tbody>
        </table>
      </div>
      <dl class="plan-steps">${chosenPlan.steps.map((option, index) => `<div><dt class="metric-row"><span>${state.enemies[state.room + index].name}</span>${chargeAmount(option.cost)}</dt><dd>${option.runes.map(rune => rune.name).join(', ') || 'Базовая атака'}</dd></div>`).join('')}</dl>
      <button class="button outline wide" data-action="apply-plan">Выбрать предметы по плану</button>
    </section>
  </div>`;
}

function sidebar(fight) {
  const methods = state.tab === 'methods';
  return `<aside class="panel sidebar" aria-label="Планирование боя">
    <div class="tabs">
      <button data-action="tab" data-value="forecast" aria-pressed="${!methods}" ${state.tutorialReturn && methods ? 'disabled' : ''}>Прогноз</button>
      <button data-action="tab" data-value="methods" aria-pressed="${methods}" ${state.tutorialReturn && !methods ? 'disabled' : ''}>Методы</button>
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

function replayLog(replay) {
  const runes = selection();
  return `<details class="outcome-comparison"><summary>Ход боя</summary><ol class="replay-log">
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
  const { won, rounds, loss, cost, bestLoss, wins, replay } = state.last;
  const finalBattle = state.room === state.enemies.length - 1;
  const tutorial = state.tutorialReturn;
  const trainingMessage = 'Можно повторить пробный бой с другим набором или посмотреть награды и лагерь на следующих шагах.';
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
    ${tutorial ? `<p class="muted tutorial-result-note">${trainingMessage}</p>`
      : `<details class="outcome-comparison"><summary>Разбор решений</summary><span>Мин. потери при расходе ${cost} заряда — ${bestLoss} HP. План Беллмана давал до ${wins} побед.</span></details>`}
    <div class="outcome-actions">${tutorial
      ? '<button class="button outline" data-action="retry-tutorial">Попробовать другой набор</button>'
      : `<button class="button primary" data-action="${won ? 'advance' : 'retry'}">${won ? (finalBattle ? 'Забрать награду' : 'К следующему бою') : 'Повторить поход'}</button>`}
    <button class="button outline" data-action="replay">Повтор боя</button></div>
  </section>`;
}

function visibleGear() {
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
  const visible = interactive ? recipes.filter(recipe => recipeAvailable(recipe, items)) : recipes;
  return visible.map(recipe => {
    const rune = recipe.rune;
    const crafted = available.has(rune.id);
    const ready = recipeAvailable(recipe, items);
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
  const slots = Array.from({ length: MAX_RUNES }, (_, index) => {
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
      <h3 class="stat-label">${recipeLocationIcon('equipped')}Боевые слоты <small>${equippedCount(gear)} / ${MAX_RUNES}</small></h3>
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
  const readyRecipes = gear.forged ? 0 : recipes.filter(recipe => recipeAvailable(recipe, available)).length;
  const crafted = recipes.find(recipe => recipe.rune.id === gear.forged);
  const forging = state.campMode === 'forge';
  const filled = equippedCount(gear) === MAX_RUNES;
  return `${incoming ? `<div class="reward-incoming">${sprite(incoming.id)}<span><small>Награда получена</small><strong>${incoming.name}</strong></span></div>` : ''}
    <div class="reward-modes" role="tablist" aria-label="Управление снаряжением">
      <button class="button outline" id="camp-equipment-tab" role="tab" data-action="camp-mode" data-value="equipment" aria-controls="camp-equipment-panel" aria-selected="${!forging}" tabindex="${forging ? -1 : 0}">Снаряжение</button>
      <button class="button outline" id="camp-forge-tab" role="tab" data-action="camp-mode" data-value="forge" aria-controls="camp-forge-panel" aria-selected="${forging}" tabindex="${forging ? 0 : -1}">Кузница <span>${readyRecipes || ''}</span></button>
    </div>
    <div role="tabpanel" id="camp-equipment-panel" aria-labelledby="camp-equipment-tab" ${forging ? 'hidden' : ''}>${forging ? '' : inventoryPanel(gear, { editable: true })}</div>
    <div role="tabpanel" id="camp-forge-panel" aria-labelledby="camp-forge-tab" ${forging ? '' : 'hidden'}>${forging ? (readyRecipes ? `${recipesLegend()}<p class="muted forge-note">Кузница соберёт один предмет за секцию. Оба компонента будут потрачены.</p><div class="recipe-grid">${recipeCards(gear, { interactive: true })}</div>`
      : `<p class="muted inventory-note">${crafted ? `За эту секцию собран «${crafted.rune.name}».` : 'Для сборки нужны оба компонента. Загляни в «Рецепты», чтобы увидеть, чего не хватает.'}</p>`) : ''}</div>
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
      ${sprite(attribute.icon, 'attribute-icon')}<strong>${attribute.name}</strong><span class="effect-row">${attribute.bonuses.map(args => chip(...args)).join('')}</span>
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
  for (const control of runControls) control.hidden = Boolean(frontScreen);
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
  const enemy = currentEnemy();
  const preparing = state.screen === 'prepare';
  const fight = preparing ? previewFight(hero(), enemy, selection()) : null;
  const tutorial = state.tutorialReturn;
  const title = tutorial
    ? `<div class="title-row"><h1 tabindex="-1">${state.screen === 'reward' ? 'Пробный лагерь' : 'Пробный бой'}</h1></div>`
    : `<div class="title-row"><div><p title="100% соответствует обычным параметрам монстров на этой глубине">Угроза ${state.threat}%</p><h1 tabindex="-1">Секция ${state.sector}</h1></div><p class="total-cleared"><span aria-hidden="true">✦</span> Побед за поход <strong>${state.cleared - Number(replayPlaying && state.last.won)}</strong></p></div>`;
  app.innerHTML = `${title}
    ${tutorial ? tutorialGuide() : ''}
    ${state.screen === 'reward' ? '' : tutorial ? `<div class="tutorial-route">${routeBar()}</div>` : routeBar()}
    <div class="game-grid ${preparing ? '' : 'wide-center'}">
      ${heroPanel()}
      <div class="center-column">
        ${state.screen === 'reward' ? rewardPanel() : preparing ? enemyPanel(enemy) + runePanel(enemy, fight) : resultPanel()}
      </div>
      ${preparing ? sidebar(fight) : ''}
    </div>`;
  if (tutorial) app.querySelector(currentTutorialStep().target)?.classList.add('tutorial-spotlight');
  if (focus?.isConnected) return;
  const controls = Array.from(app.querySelectorAll('[data-action]:not(:disabled)'));
  const replacement = controls.find(element => element.dataset.action === focus?.dataset.action && element.dataset.value === focus?.dataset.value);
  replacement?.focus({ preventScroll: true });
}

function resolveFight() {
  if (state.screen !== 'prepare' || (state.tutorialReturn && currentTutorialStep().id !== 'fight')) return;
  const enemy = currentEnemy();
  const stats = hero();
  const chosen = selection();
  const fight = previewFight(stats, enemy, chosen);
  const comparison = state.tutorialReturn ? {} : {
    bestLoss: findLoadout(availableRunes(), stats, enemy, fight.cost, true).best.loss,
    wins: currentPlan().best.wins,
  };
  const replay = traceFight(stats, enemy, chosen, state.health);
  const won = fight.loss < state.health;
  const loss = Math.min(state.health, fight.loss);
  for (const rune of chosen) state.spent.add(rune.id);
  state.health -= loss;
  state.energy -= fight.cost;
  if (!state.tutorialReturn) state.cleared += Number(won);
  state.last = { ...fight, won, loss, replay, ...comparison };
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
  const candidates = shuffled(runePool.filter(rune => !learned.has(rune.id) && !state.seenDrops.has(rune.id)), state.seed ^ state.sector);
  const component = candidates.find(rune => recipes.some(recipe =>
    recipe.parts.includes(rune.id) && recipeAvailable(recipe, [...owned, rune])));
  const prioritized = component ? [component, ...candidates.filter(rune => rune !== component)] : candidates;
  const physical = prioritized.find(rune => rune.type === 'physical');
  const magic = prioritized.find(rune => rune.type === 'magic');
  const defense = prioritized.find(rune => !damageType[rune.type]);
  state.offers = [...new Set([physical, magic, defense, ...prioritized])].filter(Boolean).slice(0, 3);
  for (const offer of state.offers) state.seenDrops.add(offer.id);
}

function nextSector() {
  if (state.screen !== 'reward' || !state.statPick || !state.camp || equippedCount(state.camp) !== MAX_RUNES) return;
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
      <p>«Обучение» в «Кладовой знаний» открывает пробный бой и знакомит с интерфейсом. Для похода выбери <strong>6 из 10 предметов</strong>.</p>
      <p>В каждой секции тебя ждут три случайных врага.</p>
      <div class="rules-flow"><strong>20%</strong><span>→</span><strong>4%</strong><span>Минимум победных раскладок снижается с глубиной.</span></div>
    </section>
    <section>
      <h3 class="stat-label">${sprite('charge')}Заряд и бой</h3>
      <p>Возьми до двух предметов. Каждый можно использовать один раз за секцию, а заряд общий на три боя.</p>
      <div class="effect-row">${chip('strike', 'Герой бьёт первым')}${chip('counter', 'Враг может контратаковать')}</div>
    </section>
    <section>
      <h3 class="stat-label">${sprite('armor-penetration')}Пробитие</h3>
      <p>Базовое и предметное пробитие складываются с убывающей полезностью. Итог применяется ко всему урону соответствующего типа.</p>
      <div class="effect-row">${chip('armor', 'Броня 30%')}<span aria-hidden="true">−</span>${chip('armor-penetration', 'Пробитие 20%')}<span aria-hidden="true">→</span><strong>10%</strong></div>
      <p>Пробитие снижает сопротивление цели и усиливает соответствующий тип урона.</p>
      <div class="rules-flow"><strong>15% + 30% → 40,5%</strong><span>Базовое и предметное пробитие складываются с убывающей полезностью. Броня и сопротивление магии считаются отдельно.</span></div>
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
      <p>После трёх побед повысь характеристику, забери предмет и обнови набор. Показанные награды больше не выпадут.</p>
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
      <h3>Методы</h3>
      <dl><div><dt>Ветви и границы</dt><dd>Подбирают предметы для одного боя.</dd></div><div><dt>План Беллмана</dt><dd>Распределяет предметы и заряд на оставшиеся бои секции.</dd></div></dl>
    </section>
  </div>`;
}

const actions = {
  'open-title'() { frontScreen = 'title'; },
  'open-knowledge'() { frontScreen = 'knowledge'; },
  'open-run'() { frontScreen = null; },
  'start-tutorial': startTutorial,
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
    const active = Number(index) === state.room && state.screen === 'prepare';
    document.querySelector('#enemy-info-stats').innerHTML = active ? enemyStats(enemy, selection(), hero()) : enemyStats(enemy);
    enemyInfo.showModal();
  },
  rune(id) {
    if (state.selected.delete(id)) return;
    const rune = state.runes.find(item => item.id === id);
    if (state.spent.has(id) || state.selected.size >= RUNE_SLOTS) return;
    if (previewFight(hero(), currentEnemy(), selection()).cost + rune.cost <= state.energy) state.selected.add(id);
  },
  tab(value) { state.tab = value; },
  'trace-back'() { state.traceStep--; },
  'trace-next'() { state.traceStep++; },
  'apply-local'() {
    state.selected = new Set(currentSearch().best.runes.map(rune => rune.id));
    if (!state.tutorialReturn) state.tab = 'forecast';
  },
  'apply-plan'() {
    const plan = currentPlan();
    const chosen = plan.openings.find(option => option.mask === state.planMask) ?? plan.best;
    state.selected = new Set(chosen.runes.map(rune => rune.id));
    if (!state.tutorialReturn) state.tab = 'forecast';
  },
  'plan-option'(value) { state.planMask = Number(value); },
  fight: resolveFight,
  advance,
  retry() { reset(state.seed); },
  'stat-pick'(id) {
    state.statPick = id;
    if (state.offers.length) state.rewardStep = 2;
    else {
      state.camp ??= prepareCamp(state);
      state.rewardStep = 3;
    }
    if (state.tutorialReturn) setTutorialStep('item-reward');
  },
  'reward-pick'(id) {
    const rune = state.offers.find(offer => offer.id === id);
    if (!rune) return;
    if (state.runePick !== id || !state.camp) state.camp = prepareCamp(state, rune);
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
    if (equippedCount(state.camp) < MAX_RUNES) {
      state.campMode = 'equipment';
      if (state.tutorialReturn) setTutorialStep('descend');
    }
  },
  'next-sector': nextSector,
};

app.addEventListener('click', event => {
  const target = event.target.closest('button[data-action]');
  if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true') return;
  if (suppressCampClick && target.matches('[data-camp-zone]')) return;
  const action = target.dataset.action;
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
  if (['start-run', 'next-sector'].includes(action) && state.screen === 'prepare') {
    app.querySelector('h1')?.focus();
    return;
  }
  if (['fight', 'advance', 'retry', 'apply-local', 'apply-plan'].includes(action)) {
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
