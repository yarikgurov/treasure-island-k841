export const GAME_RULES = {
  coinScore: 100,
  enemyScore: 250,
  levelBonus: 500,
  lifeBonus: 100,
  maxLevel: 3,
  startingLives: 3,
} as const;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function horizontalVelocity(direction: -1 | 0 | 1, speed = 320): number {
  return clamp(direction, -1, 1) * speed;
}

export function canJump(onGround: boolean, jumpHeld: boolean, jumpConsumed: boolean): boolean {
  return onGround && jumpHeld && !jumpConsumed;
}

export function isStomp(playerBottom: number, enemyTop: number, verticalVelocity: number): boolean {
  return verticalVelocity > 0 && playerBottom <= enemyTop + 22;
}

export function coinScore(currentScore: number): number {
  return Math.max(0, currentScore) + GAME_RULES.coinScore;
}

export function enemyScore(currentScore: number): number {
  return Math.max(0, currentScore) + GAME_RULES.enemyScore;
}

export function levelCompletionBonus(lives: number): number {
  return GAME_RULES.levelBonus + clamp(Math.floor(lives), 0, GAME_RULES.startingLives) * GAME_RULES.lifeBonus;
}

export function unlockedLevelAfterCompletion(completedLevel: number): number {
  return clamp(Math.floor(completedLevel) + 1, 1, GAME_RULES.maxLevel);
}

export function mergeProgress(
  local: { current_level: number; score: number; achievements: string[] },
  remote: { current_level: number; score: number; best_score?: number; achievements: string[] },
): { current_level: number; score: number; achievements: string[] } {
  return {
    current_level: clamp(Math.max(local.current_level, remote.current_level), 1, GAME_RULES.maxLevel),
    score: Math.max(0, local.score, remote.score, remote.best_score ?? 0),
    achievements: [...new Set([...local.achievements, ...remote.achievements])].sort(),
  };
}

export function achievementSet(events: { coin?: boolean; stomp?: boolean; levelOne?: boolean; victory?: boolean; flawless?: boolean }): string[] {
  const result: string[] = [];
  if (events.coin) result.push('first_coin');
  if (events.stomp) result.push('enemy_hopper');
  if (events.levelOne) result.push('level_one');
  if (events.victory) result.push('treasure_hunter');
  if (events.flawless) result.push('flawless');
  return result;
}
