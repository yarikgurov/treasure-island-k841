import Phaser from 'phaser';
import { AudioManager } from './audio';
import { LEVELS, type LevelConfig } from './levels';
import {
  canJump,
  coinScore,
  enemyScore,
  horizontalVelocity,
  isStomp,
  levelCompletionBonus,
  unlockedLevelAfterCompletion,
} from './logic';
import type { GameCallbacks, GameSnapshot, GameState } from './types';

interface SceneData {
  level?: number;
  score?: number;
  lives?: number;
  state?: GameState;
  achievements?: string[];
}

type ArcadeSprite = Phaser.Physics.Arcade.Sprite;
type Keys = { left: Phaser.Input.Keyboard.Key; right: Phaser.Input.Keyboard.Key; jump: Phaser.Input.Keyboard.Key; altLeft: Phaser.Input.Keyboard.Key; altRight: Phaser.Input.Keyboard.Key; altJump: Phaser.Input.Keyboard.Key };

function createTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists('jim-0')) return;
  const g = scene.add.graphics();
  g.fillStyle(0xffffff, 1).fillRect(0, 0, 2, 2).generateTexture('pixel', 2, 2).clear();

  g.fillStyle(0xd8a24a).fillRect(0, 0, 64, 64).fillStyle(0x9d5a32).fillRect(0, 44, 64, 20);
  g.fillStyle(0xf1d68a).fillRect(0, 0, 64, 7).fillStyle(0xb9823e).fillRect(8, 18, 8, 4).fillRect(42, 30, 10, 4).fillRect(24, 51, 6, 3);
  g.generateTexture('sand', 64, 64).clear();
  g.fillStyle(0x76513c).fillRoundedRect(0, 0, 64, 32, 5).fillStyle(0xc49a55).fillRect(0, 4, 64, 6);
  g.generateTexture('wood', 64, 32).clear();

  for (let frame = 0; frame < 2; frame += 1) {
    g.fillStyle(0x233044).fillRect(14, 4, 22, 9); // hair
    g.fillStyle(0xf2bd8d).fillRect(13, 11, 24, 19); // face
    g.fillStyle(0x172638).fillRect(frame ? 29 : 20, 17, 4, 4); // eye
    g.fillStyle(0xf1e5c6).fillRect(10, 30, 30, 20); // shirt
    g.fillStyle(0x315a70).fillRect(10, 35, 30, 5).fillRect(10, 45, 30, 5);
    g.fillStyle(0x263c55).fillRect(12, 50, 11, 10).fillRect(28, 50, 11, 10);
    g.fillStyle(0x151d2c).fillRect(frame ? 9 : 12, 59, 14, 5).fillRect(frame ? 28 : 25, 59, 14, 5);
    g.generateTexture(`jim-${frame}`, 48, 64).clear();
  }

  for (let frame = 0; frame < 2; frame += 1) {
    g.fillStyle(0x9d3c32).fillEllipse(28, 31, 45, 30).fillStyle(0xe26947).fillEllipse(28, 24, 34, 20);
    g.fillStyle(0x1a2734).fillCircle(18, 21, 3).fillCircle(37, 21, 3);
    g.lineStyle(5, 0x9d3c32).lineBetween(8, 30, 1, frame ? 18 : 39).lineBetween(47, 30, 55, frame ? 39 : 18);
    g.lineStyle(4, 0x692c2a).lineBetween(13, 42, 7, 49).lineBetween(25, 43, 22, 51).lineBetween(36, 42, 43, 49);
    g.generateTexture(`crab-${frame}`, 56, 52).clear();
  }

  g.fillStyle(0x222a38).fillRect(9, 3, 40, 10).fillTriangle(5, 12, 51, 12, 30, 1);
  g.fillStyle(0xe3ad7c).fillRect(15, 13, 29, 22).fillStyle(0x39291f).fillRect(13, 28, 33, 12);
  g.fillStyle(0x9b3b35).fillRect(10, 39, 36, 18).fillStyle(0x253449).fillRect(12, 55, 13, 8).fillRect(31, 55, 13, 8);
  g.generateTexture('pirate', 56, 64).clear();

  g.fillStyle(0xffd65a).fillCircle(16, 16, 14).lineStyle(3, 0x9c642c).strokeCircle(16, 16, 13);
  g.fillStyle(0xb9792d).fillRect(13, 8, 6, 16).generateTexture('coin', 32, 32).clear();

  g.fillStyle(0x5b3023).fillRoundedRect(3, 20, 70, 40, 5).fillStyle(0xa95c2d).fillRoundedRect(3, 8, 70, 28, 12);
  g.lineStyle(5, 0xe3b64f).strokeRoundedRect(3, 8, 70, 52, 8).lineBetween(9, 29, 67, 29);
  g.fillStyle(0xffdc64).fillRect(32, 26, 13, 20).fillStyle(0x5b3023).fillCircle(38, 34, 3);
  g.generateTexture('chest', 76, 64).clear();

  g.fillStyle(0xf8edcf, 0.85).fillCircle(28, 28, 22).fillCircle(52, 22, 28).fillCircle(80, 30, 20).fillRect(24, 28, 62, 22);
  g.generateTexture('cloud', 104, 52).clear();

  g.fillStyle(0x76513c).fillRect(45, 55, 13, 100);
  g.fillStyle(0x285b46);
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI * 2 * i) / 6;
    g.fillTriangle(50, 48, 50 + Math.cos(angle) * 65, 48 + Math.sin(angle) * 35, 50 + Math.cos(angle + 0.5) * 40, 48 + Math.sin(angle + 0.5) * 24);
  }
  g.generateTexture('palm', 120, 155).clear();

  g.fillStyle(0xeff5dc).fillCircle(16, 16, 15).fillStyle(0x233044).fillCircle(16, 16, 5);
  g.generateTexture('spark', 32, 32).destroy();
}

export class IslandScene extends Phaser.Scene {
  private callbacks: GameCallbacks;
  private audio = new AudioManager();
  private level = 1;
  private score = 0;
  private lives = 3;
  private state: GameState = 'title';
  private achievements: string[] = [];
  private coinsCollected = 0;
  private hitTaken = false;
  private levelConfig: LevelConfig = LEVELS[0];
  private player!: ArcadeSprite;
  private platforms!: Phaser.Physics.Arcade.StaticGroup;
  private coins!: Phaser.Physics.Arcade.Group;
  private enemies!: Phaser.Physics.Arcade.Group;
  private keys!: Keys;
  private virtual = { left: false, right: false, jump: false };
  private jumpConsumed = false;
  private invulnerableUntil = 0;
  private lastMetrics = 0;

  constructor(callbacks: GameCallbacks) {
    super('IslandScene');
    this.callbacks = callbacks;
  }

  init(data: SceneData): void {
    this.level = Phaser.Math.Clamp(data.level ?? 1, 1, LEVELS.length);
    this.score = data.score ?? 0;
    this.lives = data.lives ?? 3;
    this.state = data.state ?? 'title';
    this.achievements = data.achievements ?? [];
    this.coinsCollected = 0;
    this.hitTaken = false;
    this.jumpConsumed = false;
    this.invulnerableUntil = 0;
    this.virtual = { left: false, right: false, jump: false };
  }

  create(): void {
    createTextures(this);
    this.levelConfig = LEVELS[this.level - 1];
    this.cameras.main.setBackgroundColor(this.levelConfig.sky);
    this.physics.world.setBounds(0, 0, this.levelConfig.width, 720, true, true, true, false);
    this.buildBackground();
    this.buildLevel();
    this.bindInput();
    this.cameras.main.setBounds(0, 0, this.levelConfig.width, 720);
    this.cameras.main.startFollow(this.player, true, 0.1, 0.1, -180, 0);
    this.cameras.main.setDeadzone(300, 180);
    if (this.state === 'playing') this.audio.startMusic(this.level);
    else this.physics.pause();
    this.emitState();
    if (this.level === 3) this.add.text(30, 110, 'ПЕЩЕРА КАПИТАНА', { fontFamily: 'monospace', fontSize: '22px', color: '#f4cf67' }).setScrollFactor(0);
  }

  private buildBackground(): void {
    const night = this.level === 3;
    this.add.circle(1080, 110, 58, night ? 0xe9e2c1 : 0xffdf69, 0.9).setScrollFactor(0.1);
    for (let x = 200; x < this.levelConfig.width; x += 650) {
      this.add.image(x, 110 + (x % 3) * 24, 'cloud').setAlpha(night ? 0.18 : 0.65).setScrollFactor(0.2);
    }
    this.add.rectangle(0, 610, this.levelConfig.width * 2, 220, night ? 0x142d42 : 0x267f91).setOrigin(0, 0.5).setScrollFactor(0.45);
    for (let x = 260; x < this.levelConfig.width; x += 540) {
      this.add.image(x, 555, 'palm').setScale(0.8 + (x % 4) * 0.05).setAlpha(night ? 0.45 : 0.8).setScrollFactor(0.65);
    }
  }

  private buildLevel(): void {
    this.platforms = this.physics.add.staticGroup();
    for (const platform of this.levelConfig.platforms) {
      const key = platform.height > 40 ? 'sand' : 'wood';
      this.add.tileSprite(platform.x + platform.width / 2, platform.y + platform.height / 2, platform.width, platform.height, key);
      this.platforms.create(platform.x + platform.width / 2, platform.y + platform.height / 2, 'pixel')
        .setDisplaySize(platform.width, platform.height).setVisible(false).refreshBody();
    }
    this.player = this.physics.add.sprite(this.levelConfig.spawn.x, this.levelConfig.spawn.y, 'jim-0');
    this.player.setCollideWorldBounds(true).setDragX(1700).setMaxVelocity(380, 1100);
    this.player.body?.setSize(34, 58);
    this.player.setOffset(7, 4);
    this.physics.add.collider(this.player, this.platforms);
    if (!this.anims.exists('walk')) this.anims.create({ key: 'walk', frames: [{ key: 'jim-0' }, { key: 'jim-1' }], frameRate: 9, repeat: -1 });
    if (!this.anims.exists('crab-walk')) this.anims.create({ key: 'crab-walk', frames: [{ key: 'crab-0' }, { key: 'crab-1' }], frameRate: 7, repeat: -1 });

    this.coins = this.physics.add.group({ allowGravity: false, immovable: true });
    for (const point of this.levelConfig.coins) {
      const coin = this.coins.create(point.x, point.y, 'coin') as ArcadeSprite;
      coin.body?.setCircle(13);
      this.tweens.add({ targets: coin, y: point.y - 8, duration: 650 + (point.x % 250), yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }
    this.physics.add.overlap(this.player, this.coins, (_, object) => this.collectCoin(object as ArcadeSprite));

    this.enemies = this.physics.add.group();
    for (const config of this.levelConfig.enemies) {
      const enemy = this.enemies.create(config.x, config.y, config.kind === 'crab' ? 'crab-0' : 'pirate') as ArcadeSprite;
      enemy.setData(config).setVelocityX(config.speed).setBounceX(1).setCollideWorldBounds(true);
      enemy.body?.setSize(config.kind === 'crab' ? 45 : 38, config.kind === 'crab' ? 38 : 55);
      if (config.kind === 'crab') enemy.play('crab-walk');
    }
    this.physics.add.collider(this.enemies, this.platforms);
    this.physics.add.overlap(this.player, this.enemies, (_, object) => this.hitEnemy(object as ArcadeSprite));
    const chest = this.physics.add.staticSprite(this.levelConfig.chest.x, this.levelConfig.chest.y, 'chest');
    this.physics.add.overlap(this.player, chest, () => this.completeLevel());
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard!;
    this.keys = keyboard.addKeys({
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
      jump: Phaser.Input.Keyboard.KeyCodes.SPACE,
      altLeft: Phaser.Input.Keyboard.KeyCodes.LEFT,
      altRight: Phaser.Input.Keyboard.KeyCodes.RIGHT,
      altJump: Phaser.Input.Keyboard.KeyCodes.UP,
    }) as Keys;
    keyboard.addCapture('SPACE,UP,DOWN,LEFT,RIGHT');
    keyboard.on('keydown-W', () => { this.virtual.jump = true; });
    keyboard.on('keyup-W', () => { this.virtual.jump = false; });
    keyboard.on('keydown-P', () => this.state === 'paused' ? this.resumeGame() : this.pauseGame());
    keyboard.on('keydown-ESC', () => this.state === 'paused' ? this.resumeGame() : this.pauseGame());
    keyboard.on('keydown-M', () => this.toggleMute());
    keyboard.on('keydown-SPACE', () => { if (this.state === 'title') this.startRun(1); });
  }

  update(time: number): void {
    if (this.state !== 'playing') return;
    const left = this.keys.left.isDown || this.keys.altLeft.isDown || this.virtual.left;
    const right = this.keys.right.isDown || this.keys.altRight.isDown || this.virtual.right;
    const jump = this.keys.jump.isDown || this.keys.altJump.isDown || this.virtual.jump;
    const direction = left === right ? 0 : left ? -1 : 1;
    this.player.setVelocityX(horizontalVelocity(direction));
    this.player.setFlipX(direction < 0);
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    if (direction && body.blocked.down) this.player.anims.play('walk', true);
    else this.player.anims.stop();
    if (canJump(body.blocked.down || body.touching.down, jump, this.jumpConsumed)) {
      this.player.setVelocityY(-680);
      this.jumpConsumed = true;
      this.audio.sfx('jump');
    }
    if (!jump) this.jumpConsumed = false;
    if (body.velocity.y < -220 && !jump) this.player.setVelocityY(-220);

    for (const child of this.enemies.getChildren()) {
      const enemy = child as ArcadeSprite;
      if (!enemy.active) continue;
      if (enemy.x <= enemy.getData('minX')) enemy.setVelocityX(Math.abs(enemy.getData('speed')));
      if (enemy.x >= enemy.getData('maxX')) enemy.setVelocityX(-Math.abs(enemy.getData('speed')));
      enemy.setFlipX((enemy.body?.velocity.x ?? 0) < 0);
    }
    if (this.player.y > 745) {
      this.player.setPosition(this.levelConfig.spawn.x, this.levelConfig.spawn.y).setVelocity(0, 0);
      this.damage(true);
    }
    if (time - this.lastMetrics > 1000) {
      this.lastMetrics = time;
      this.emitState();
    }
  }

  private collectCoin(coin: ArcadeSprite): void {
    if (!coin.active) return;
    coin.disableBody(true, true);
    this.coinsCollected += 1;
    this.score = coinScore(this.score);
    this.addAchievement('first_coin');
    this.audio.sfx('coin');
    this.burst(coin.x, coin.y, 0xffd65a);
    this.floatText(coin.x, coin.y - 20, '+100');
    this.emitState();
  }

  private hitEnemy(enemy: ArcadeSprite): void {
    if (!enemy.active || this.state !== 'playing') return;
    const playerBody = this.player.body as Phaser.Physics.Arcade.Body;
    const enemyBody = enemy.body as Phaser.Physics.Arcade.Body;
    if (isStomp(playerBody.bottom, enemyBody.top, playerBody.velocity.y)) {
      enemy.disableBody(true, true);
      this.player.setVelocityY(-420);
      this.score = enemyScore(this.score);
      this.addAchievement('enemy_hopper');
      this.audio.sfx('stomp');
      this.burst(enemy.x, enemy.y, 0xe26947);
      this.floatText(enemy.x, enemy.y - 30, '+250');
      this.emitState();
    } else this.damage(false);
  }

  private damage(fromFall: boolean): void {
    const now = this.time.now;
    if ((!fromFall && now < this.invulnerableUntil) || this.state !== 'playing') return;
    this.invulnerableUntil = now + 1400;
    this.lives -= 1;
    this.hitTaken = true;
    this.audio.sfx('hurt');
    this.cameras.main.shake(180, 0.009);
    this.cameras.main.flash(120, 180, 65, 45);
    if (!fromFall) this.player.setVelocity(this.player.flipX ? 250 : -250, -350);
    this.tweens.add({ targets: this.player, alpha: 0.25, duration: 100, yoyo: true, repeat: 5 });
    if (this.lives <= 0) this.finish('gameOver');
    else this.emitState();
  }

  private completeLevel(): void {
    if (this.state !== 'playing') return;
    this.score += levelCompletionBonus(this.lives);
    if (this.level === 1) this.addAchievement('level_one');
    if (this.level === LEVELS.length) {
      this.addAchievement('treasure_hunter');
      if (!this.hitTaken) this.addAchievement('flawless');
    }
    this.audio.sfx('win');
    this.burst(this.player.x, this.player.y - 30, 0xffd65a, 24);
    this.finish(this.level === LEVELS.length ? 'victory' : 'levelComplete');
  }

  private finish(state: GameState): void {
    this.state = state;
    this.physics.pause();
    this.audio.stopMusic();
    this.player.setVelocity(0, 0);
    this.emitSave();
    this.emitState();
  }

  private addAchievement(name: string): void {
    if (!this.achievements.includes(name)) this.achievements.push(name);
  }

  private emitSave(): void {
    this.callbacks.onSave({
      current_level: this.state === 'levelComplete' ? unlockedLevelAfterCompletion(this.level) : this.level,
      score: this.score,
      achievements: [...this.achievements],
    });
  }

  private burst(x: number, y: number, tint: number, count = 10): void {
    this.add.particles(x, y, 'spark', {
      speed: { min: 70, max: 220 }, lifespan: 450, quantity: count, maxParticles: count,
      scale: { start: 0.2, end: 0 }, tint, blendMode: 'ADD', emitting: false,
    }).explode(count);
  }

  private floatText(x: number, y: number, text: string): void {
    const label = this.add.text(x, y, text, { fontFamily: 'monospace', fontSize: '22px', color: '#fff2a8', stroke: '#172638', strokeThickness: 4 }).setOrigin(0.5);
    this.tweens.add({ targets: label, y: y - 55, alpha: 0, duration: 700, onComplete: () => label.destroy() });
  }

  private emitState(): void {
    this.callbacks.onState(this.snapshot());
  }

  snapshot(): GameSnapshot {
    return {
      state: this.state,
      level: this.level,
      score: this.score,
      lives: this.lives,
      coins: this.coinsCollected,
      totalCoins: this.levelConfig.coins.length,
      muted: this.audio.muted,
      fps: Math.round(this.game.loop.actualFps || 0),
      playerX: Math.round(this.player?.x || 0),
      playerY: Math.round(this.player?.y || 0),
    };
  }

  startRun(level = 1): void {
    this.audio.sfx('click');
    this.scene.restart({ level, score: 0, lives: 3, state: 'playing', achievements: [] });
  }

  restart(): void { this.startRun(this.level); }
  nextLevel(): void {
    const next = Math.min(this.level + 1, LEVELS.length);
    this.scene.restart({ level: next, score: this.score, lives: this.lives, state: 'playing', achievements: this.achievements });
  }
  toTitle(): void { this.scene.restart({ level: 1, state: 'title' }); this.audio.stopMusic(); }

  pauseGame(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.physics.pause();
    this.audio.stopMusic();
    this.emitState();
  }

  resumeGame(): void {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.physics.resume();
    this.audio.startMusic(this.level);
    this.emitState();
  }

  toggleMute(): void {
    const muted = this.audio.toggle();
    if (!muted && this.state === 'playing') this.audio.startMusic(this.level);
    this.emitState();
  }

  setVirtualInput(key: 'left' | 'right' | 'jump', pressed: boolean): void {
    this.virtual[key] = pressed;
  }

  testFinishLevel(): void { this.completeLevel(); }
  testDamage(): void { this.invulnerableUntil = 0; this.damage(false); }
  shutdownAudio(): void { this.audio.destroy(); }
}
