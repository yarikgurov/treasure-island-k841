export type GameState = 'title' | 'playing' | 'paused' | 'levelComplete' | 'victory' | 'gameOver';

export interface GameSnapshot {
  state: GameState;
  level: number;
  score: number;
  lives: number;
  coins: number;
  totalCoins: number;
  muted: boolean;
  fps: number;
  playerX: number;
  playerY: number;
}

export interface SaveEvent {
  current_level: number;
  score: number;
  achievements: string[];
}

export interface GameCallbacks {
  onState: (snapshot: GameSnapshot) => void;
  onSave: (progress: SaveEvent) => void;
}

export interface GameHandle {
  start: (level?: number) => void;
  pause: () => void;
  resume: () => void;
  restart: () => void;
  nextLevel: () => void;
  toTitle: () => void;
  toggleMute: () => void;
  setVirtualInput: (key: 'left' | 'right' | 'jump', pressed: boolean) => void;
  getSnapshot: () => GameSnapshot;
  destroy: () => void;
}
