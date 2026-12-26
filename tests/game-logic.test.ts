import { describe, expect, it } from 'vitest';
import {
  achievementSet,
  canJump,
  clamp,
  coinScore,
  enemyScore,
  horizontalVelocity,
  isStomp,
  levelCompletionBonus,
  mergeProgress,
  unlockedLevelAfterCompletion,
} from '../src/game/logic';

describe('движение и прыжок', () => {
  it('ограничивает скорость и направление', () => {
    expect(horizontalVelocity(-1)).toBe(-320);
    expect(horizontalVelocity(0)).toBe(0);
    expect(horizontalVelocity(1)).toBe(320);
    expect(clamp(10, 1, 3)).toBe(3);
  });

  it('запрещает повторный прыжок в воздухе', () => {
    expect(canJump(true, true, false)).toBe(true);
    expect(canJump(false, true, false)).toBe(false);
    expect(canJump(true, true, true)).toBe(false);
    expect(canJump(true, false, false)).toBe(false);
  });

  it('засчитывает stomp только при движении вниз сверху', () => {
    expect(isStomp(90, 100, 250)).toBe(true);
    expect(isStomp(90, 100, -100)).toBe(false);
    expect(isStomp(130, 100, 250)).toBe(false);
  });
});

describe('очки и уровни', () => {
  it('начисляет очки за монету и врага', () => {
    expect(coinScore(100)).toBe(200);
    expect(enemyScore(100)).toBe(350);
  });

  it('рассчитывает граничные значения бонуса за жизни', () => {
    expect(levelCompletionBonus(3)).toBe(800);
    expect(levelCompletionBonus(0)).toBe(500);
    expect(levelCompletionBonus(-2)).toBe(500);
    expect(levelCompletionBonus(99)).toBe(800);
  });

  it('открывает уровни последовательно без выхода за границы', () => {
    expect(unlockedLevelAfterCompletion(1)).toBe(2);
    expect(unlockedLevelAfterCompletion(2)).toBe(3);
    expect(unlockedLevelAfterCompletion(3)).toBe(3);
  });
});

describe('сохранение и достижения', () => {
  it('объединяет две вкладки без потери прогресса', () => {
    const result = mergeProgress(
      { current_level: 2, score: 500, achievements: ['first_coin'] },
      { current_level: 3, best_score: 900, score: 700, achievements: ['level_one'] },
    );
    expect(result).toEqual({ current_level: 3, score: 900, achievements: ['first_coin', 'level_one'] });
  });

  it('не дублирует достижения', () => {
    const result = mergeProgress(
      { current_level: 1, score: 100, achievements: ['first_coin', 'first_coin'] },
      { current_level: 1, score: 100, achievements: ['first_coin'] },
    );
    expect(result.achievements).toEqual(['first_coin']);
  });

  it('создаёт набор достижений по событиям', () => {
    expect(achievementSet({ coin: true, stomp: true, victory: true })).toEqual(['first_coin', 'enemy_hopper', 'treasure_hunter']);
    expect(achievementSet({})).toEqual([]);
  });
});
