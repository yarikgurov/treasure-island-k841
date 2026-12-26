import Phaser from 'phaser';
import { IslandScene } from './IslandScene';
import type { GameCallbacks, GameHandle } from './types';

declare global {
  interface Window {
    __GAME_READY__?: boolean;
    __gameProbe?: () => ReturnType<GameHandle['getSnapshot']>;
    __gameTest?: { finishLevel: () => void; damage: () => void };
  }
}

export function createGame(parent: HTMLElement, callbacks: GameCallbacks): GameHandle {
  const scene = new IslandScene(callbacks);
  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    parent,
    width: 1280,
    height: 720,
    backgroundColor: '#102c3c',
    pixelArt: false,
    antialias: true,
    roundPixels: true,
    physics: {
      default: 'arcade',
      arcade: { gravity: { x: 0, y: 1500 }, fps: 60, debug: false },
    },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: 1280, height: 720 },
    fps: { target: 60, forceSetTimeOut: false },
    scene: [scene],
  });
  const handle: GameHandle = {
    start: (level = 1) => scene.startRun(level),
    pause: () => scene.pauseGame(),
    resume: () => scene.resumeGame(),
    restart: () => scene.restart(),
    nextLevel: () => scene.nextLevel(),
    toTitle: () => scene.toTitle(),
    toggleMute: () => scene.toggleMute(),
    setVirtualInput: (key, pressed) => scene.setVirtualInput(key, pressed),
    getSnapshot: () => scene.snapshot(),
    destroy: () => {
      scene.shutdownAudio();
      game.destroy(true);
      window.__GAME_READY__ = false;
      delete window.__gameProbe;
      delete window.__gameTest;
    },
  };
  window.__gameProbe = () => handle.getSnapshot();
  if (import.meta.env.DEV) window.__gameTest = { finishLevel: () => scene.testFinishLevel(), damage: () => scene.testDamage() };
  game.events.once('island-ready', () => {
    window.__GAME_READY__ = true;
    parent.dispatchEvent(new Event('ready'));
  });
  return handle;
}
