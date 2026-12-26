export interface RectConfig { x: number; y: number; width: number; height: number }
export interface PointConfig { x: number; y: number }
export interface EnemyConfig extends PointConfig { minX: number; maxX: number; speed: number; kind: 'crab' | 'pirate' }
export interface LevelConfig {
  name: string;
  subtitle: string;
  width: number;
  sky: number;
  spawn: PointConfig;
  platforms: RectConfig[];
  coins: PointConfig[];
  enemies: EnemyConfig[];
  chest: PointConfig;
}

const row = (xs: number[], y: number): PointConfig[] => xs.map((x) => ({ x, y }));

export const LEVELS: LevelConfig[] = [
  {
    name: 'Пальмовый берег',
    subtitle: 'Собери монеты и найди старый сундук',
    width: 3200,
    sky: 0x7cc8c2,
    spawn: { x: 110, y: 570 },
    platforms: [
      { x: 0, y: 660, width: 3200, height: 60 },
      { x: 410, y: 540, width: 260, height: 28 },
      { x: 870, y: 455, width: 230, height: 28 },
      { x: 1320, y: 550, width: 300, height: 28 },
      { x: 1840, y: 470, width: 260, height: 28 },
      { x: 2390, y: 540, width: 260, height: 28 },
    ],
    coins: [
      ...row([220, 290, 460, 540, 620, 900, 980, 1060], 590),
      ...row([1370, 1450, 1530, 1880, 1960, 2040, 2430, 2510, 2590, 2820], 500),
    ],
    enemies: [
      { x: 740, y: 610, minX: 700, maxX: 840, speed: 70, kind: 'crab' },
      { x: 1250, y: 600, minX: 1160, maxX: 1300, speed: 85, kind: 'pirate' },
      { x: 1740, y: 610, minX: 1680, maxX: 1820, speed: 85, kind: 'crab' },
      { x: 2280, y: 600, minX: 2180, maxX: 2370, speed: 95, kind: 'pirate' },
    ],
    chest: { x: 3070, y: 592 },
  },
  {
    name: 'Проклятие бухты',
    subtitle: 'Перепрыгивай проливы и не угоди пиратам',
    width: 3500,
    sky: 0xe8a65d,
    spawn: { x: 100, y: 570 },
    platforms: [
      { x: 0, y: 660, width: 980, height: 60 },
      { x: 1100, y: 660, width: 940, height: 60 },
      { x: 2200, y: 660, width: 1300, height: 60 },
      { x: 300, y: 500, width: 240, height: 28 },
      { x: 720, y: 430, width: 200, height: 28 },
      { x: 1210, y: 520, width: 240, height: 28 },
      { x: 1630, y: 450, width: 250, height: 28 },
      { x: 2300, y: 510, width: 250, height: 28 },
      { x: 2780, y: 430, width: 240, height: 28 },
    ],
    coins: [
      ...row([180, 250, 350, 430, 510, 760, 840, 1030, 1140, 1260, 1340], 570),
      ...row([1680, 1760, 1840, 2090, 2250, 2350, 2430, 2820, 2900, 2980, 3220], 480),
    ],
    enemies: [
      { x: 600, y: 610, minX: 560, maxX: 700, speed: 100, kind: 'crab' },
      { x: 1410, y: 600, minX: 1360, maxX: 1490, speed: 110, kind: 'pirate' },
      { x: 1800, y: 610, minX: 1710, maxX: 1840, speed: 110, kind: 'crab' },
      { x: 2600, y: 600, minX: 2560, maxX: 2750, speed: 115, kind: 'pirate' },
      { x: 3180, y: 610, minX: 3100, maxX: 3300, speed: 110, kind: 'crab' },
    ],
    chest: { x: 3380, y: 592 },
  },
  {
    name: 'Пещера капитана',
    subtitle: 'Финальный рывок за сокровищем Флинта',
    width: 3800,
    sky: 0x263d54,
    spawn: { x: 100, y: 570 },
    platforms: [
      { x: 0, y: 660, width: 850, height: 60 },
      { x: 980, y: 660, width: 840, height: 60 },
      { x: 1950, y: 660, width: 760, height: 60 },
      { x: 2830, y: 660, width: 970, height: 60 },
      { x: 280, y: 490, width: 220, height: 28 },
      { x: 690, y: 410, width: 190, height: 28 },
      { x: 1080, y: 510, width: 230, height: 28 },
      { x: 1510, y: 420, width: 230, height: 28 },
      { x: 2020, y: 520, width: 230, height: 28 },
      { x: 2440, y: 430, width: 220, height: 28 },
      { x: 2930, y: 510, width: 240, height: 28 },
      { x: 3360, y: 420, width: 220, height: 28 },
    ],
    coins: [
      ...row([180, 250, 330, 410, 730, 810, 910, 1030, 1130, 1210], 560),
      ...row([1560, 1640, 1720, 1870, 2000, 2080, 2160, 2480, 2560, 2760], 470),
      ...row([2890, 2970, 3050, 3250, 3380, 3460, 3540], 480),
    ],
    enemies: [
      { x: 570, y: 610, minX: 510, maxX: 630, speed: 120, kind: 'pirate' },
      { x: 1270, y: 610, minX: 1220, maxX: 1350, speed: 125, kind: 'crab' },
      { x: 1660, y: 600, minX: 1550, maxX: 1680, speed: 125, kind: 'pirate' },
      { x: 2200, y: 610, minX: 2180, maxX: 2310, speed: 135, kind: 'crab' },
      { x: 3100, y: 600, minX: 3070, maxX: 3190, speed: 140, kind: 'pirate' },
      { x: 3540, y: 610, minX: 3450, maxX: 3580, speed: 130, kind: 'crab' },
    ],
    chest: { x: 3680, y: 592 },
  },
];
