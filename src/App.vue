<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { ApiError, OfflineError, auth, flushOfflineProgress, getLeaderboard, getProgress, saveProgress } from './api/client';
import type { LeaderboardEntry, Progress } from './api/types';
import GameCanvas from './components/GameCanvas.vue';
import { LEVELS } from './game/levels';
import type { GameHandle, GameSnapshot, SaveEvent } from './game/types';

const snapshot = reactive<GameSnapshot>({ state: 'title', level: 1, score: 0, lives: 3, coins: 0, totalCoins: 0, muted: false, fps: 0, playerX: 0, playerY: 0 });
const view = ref<'game' | 'leaderboard' | 'profile'>('game');
const progress = ref<Progress | null>(null);
const leaderboard = ref<LeaderboardEntry[]>([]);
const authOpen = ref(false);
const authMode = ref<'login' | 'register'>('login');
const username = ref('');
const password = ref('');
const authError = ref('');
const busy = ref(false);
const toast = ref('');
const loadingBoard = ref(false);
const gameReady = ref(false);
let game: GameHandle | null = null;
let pendingGuestSave: SaveEvent | null = null;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

const levelName = computed(() => LEVELS[snapshot.level - 1]?.name || '');
const unlockedLevel = computed(() => progress.value?.current_level || 1);
const achievementLabels: Record<string, { title: string; description: string; icon: string }> = {
  first_coin: { title: 'Первая находка', description: 'Собрать первую монету', icon: '◆' },
  enemy_hopper: { title: 'Ловкий прыжок', description: 'Победить врага прыжком сверху', icon: '↑' },
  level_one: { title: 'За горизонт', description: 'Пройти Пальмовый берег', icon: '⚑' },
  treasure_hunter: { title: 'Охотник за сокровищами', description: 'Найти сокровище Флинта', icon: '★' },
  flawless: { title: 'Без единой царапины', description: 'Пройти финальный уровень без урона', icon: '♢' },
};

function notify(message: string): void {
  toast.value = message;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.value = ''; }, 4200);
}

function onState(next: GameSnapshot): void { Object.assign(snapshot, next); }

async function onSave(event: SaveEvent): Promise<void> {
  if (!auth.state.user) {
    pendingGuestSave = { ...event, achievements: [...event.achievements] };
    notify('Войдите, чтобы сохранить результат на сервере.');
    return;
  }
  try {
    let current = progress.value || await getProgress();
    // A guest may finish all levels before creating an account.
    if (event.current_level === 3 && current.current_level === 1 && event.achievements.includes('level_one')) {
      current = await saveProgress({ current_level: 2, score: 0, achievements: ['level_one'], expected_version: current.version });
      progress.value = current;
    }
    progress.value = await saveProgress({ ...event, expected_version: current.version });
    pendingGuestSave = null;
    notify('Прогресс сохранён на сервере');
  } catch (error) {
    notify(error instanceof OfflineError || error instanceof ApiError ? error.message : 'Не удалось сохранить прогресс');
  }
}

function returnToGame(): void {
  if (snapshot.state === 'paused') { view.value = 'game'; game?.resume(); }
  else start(unlockedLevel.value);
}
function onReady(handle: GameHandle): void { game = handle; gameReady.value = true; }
function start(level = 1): void { view.value = 'game'; game?.start(level); }
function openAuth(mode: 'login' | 'register'): void {
  game?.pause();
  authMode.value = mode;
  authError.value = '';
  authOpen.value = true;
}

async function loadUserProgress(): Promise<void> {
  if (!auth.state.user) { progress.value = null; return; }
  progress.value = await getProgress();
  const flushed = await flushOfflineProgress();
  if (flushed) { progress.value = flushed; notify('Оффлайн-прогресс синхронизирован'); }
}

async function submitAuth(): Promise<void> {
  busy.value = true;
  authError.value = '';
  try {
    if (authMode.value === 'register') await auth.register(username.value.trim(), password.value);
    else await auth.login(username.value.trim(), password.value);
    await loadUserProgress();
    if (pendingGuestSave) await onSave(pendingGuestSave);
    authOpen.value = false;
    password.value = '';
    notify(`Добро пожаловать, ${auth.state.user?.username}!`);
  } catch (error) {
    authError.value = error instanceof ApiError ? error.message : 'Сервер недоступен. Проверьте подключение.';
  } finally { busy.value = false; }
}

async function logout(): Promise<void> {
  await auth.logout();
  progress.value = null;
  game?.toTitle();
  view.value = 'game';
  notify('Вы вышли. Серверная сессия отозвана.');
}

async function showLeaderboard(): Promise<void> {
  game?.pause();
  view.value = 'leaderboard';
  loadingBoard.value = true;
  try { leaderboard.value = await getLeaderboard(); }
  catch { notify('Не удалось загрузить таблицу лидеров'); }
  finally { loadingBoard.value = false; }
}

async function showProfile(): Promise<void> {
  game?.pause();
  if (!auth.state.user) { openAuth('login'); return; }
  view.value = 'profile';
  try { await loadUserProgress(); }
  catch { notify('Не удалось обновить профиль'); }
}

function virtualInput(key: 'left' | 'right' | 'jump', pressed: boolean): void {
  game?.setVirtualInput(key, pressed);
}

onMounted(async () => {
  window.addEventListener('keydown', (event) => {
    if (view.value !== 'game' && !authOpen.value) event.stopImmediatePropagation();
  }, true);
  await auth.initialize();
  try { await loadUserProgress(); } catch { /* guest mode remains available */ }
  window.addEventListener('online', () => { void loadUserProgress().catch(() => undefined); });
});
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <button class="brand" aria-label="ОСТРОВ СОКРОВИЩ — на главный экран" @click="view = 'game'; game?.toTitle()">
        <span class="brand-mark">☠</span>
        <span><strong>ОСТРОВ СОКРОВИЩ</strong><small>Погоня за золотом</small></span>
      </button>
      <nav class="main-nav" aria-label="Основная навигация">
        <button :class="{ active: view === 'game' }" @click="view = 'game'">Игра</button>
        <button :class="{ active: view === 'leaderboard' }" @click="showLeaderboard">Лидеры</button>
        <button :class="{ active: view === 'profile' }" @click="showProfile">Профиль</button>
      </nav>
      <div class="account-actions">
        <template v-if="auth.state.user">
          <span class="user-chip"><i />{{ auth.state.user.username }}</span>
          <button class="text-button" @click="logout">Выйти</button>
        </template>
        <button v-else class="outline-button" @click="openAuth('login')">Войти</button>
      </div>
    </header>

    <main>
      <section v-show="view === 'game'" class="game-section">
        <div class="game-frame" :class="`state-${snapshot.state}`">
          <GameCanvas :callbacks="{ onState, onSave }" @ready="onReady" />

          <div v-if="snapshot.state !== 'title'" class="hud">
            <div class="hud-group">
              <span class="hud-label">УРОВЕНЬ {{ snapshot.level }}</span>
              <strong>{{ levelName }}</strong>
            </div>
            <div class="hud-stat"><span>◆</span><strong>{{ snapshot.coins }}/{{ snapshot.totalCoins }}</strong></div>
            <div class="hud-stat"><span>СЧЁТ</span><strong>{{ snapshot.score.toString().padStart(6, '0') }}</strong></div>
            <div class="hud-stat lives"><span>ЖИЗНИ</span><strong>{{ '♥'.repeat(Math.max(0, snapshot.lives)) }}</strong></div>
            <button class="icon-button" aria-label="Пауза" @click="snapshot.state === 'paused' ? game?.resume() : game?.pause()">{{ snapshot.state === 'paused' ? '▶' : 'Ⅱ' }}</button>
            <button class="icon-button" :aria-label="snapshot.muted ? 'Включить звук' : 'Выключить звук'" @click="game?.toggleMute()">{{ snapshot.muted ? '🔇' : '♪' }}</button>
          </div>

          <div v-if="snapshot.state === 'title'" class="game-overlay title-overlay">
            <div class="title-card">
              <span class="eyebrow">2D ПРИКЛЮЧЕНИЕ · 3 УРОВНЯ</span>
              <h1>ОСТРОВ<br><em>СОКРОВИЩ</em></h1>
              <p class="title-subtitle">Погоня за золотом</p>
              <p class="title-copy">Доберись до сундука на каждом из трёх уровней. Собирай монеты, перепрыгивай проливы и побеждай пиратов прыжком сверху.</p>
              <button class="primary-button start-button" aria-label="НАЧАТЬ ПРИКЛЮЧЕНИЕ" :disabled="!gameReady" @click="start(1)"><span>{{ gameReady ? 'НАЧАТЬ ПРИКЛЮЧЕНИЕ' : 'ЗАГРУЗКА ИГРЫ…' }}</span><b aria-hidden="true">→</b></button>
              <div v-if="unlockedLevel > 1" class="level-select" aria-label="Выбор разблокированного уровня">
                <span>Начать с уровня:</span>
                <button v-for="level in unlockedLevel" :key="level" @click="start(level)">{{ level }}</button>
              </div>
              <button v-if="!auth.state.user" class="guest-note" @click="openAuth('register')">Создать аккаунт для сохранения рекордов</button>
              <span v-else class="save-note">✓ Прогресс сохраняется на сервере</span>
            </div>
            <div class="controls-card">
              <span>УПРАВЛЕНИЕ</span>
              <div><kbd>A</kbd><kbd>D</kbd><p>Движение</p></div>
              <div><kbd>W</kbd> или <kbd>SPACE</kbd><p>Прыжок</p></div>
              <div><kbd>P</kbd><p>Пауза</p></div>
            </div>
          </div>

          <div v-if="snapshot.state === 'paused'" class="game-overlay modal-overlay">
            <div class="state-card"><span class="eyebrow">ПЕРЕДЫШКА</span><h2>Пауза</h2><p>Сокровища никуда не убегут. Наверное.</p><button class="primary-button" @click="game?.resume()">Продолжить</button><button class="secondary-button" @click="game?.toTitle()">В главное меню</button></div>
          </div>

          <div v-if="snapshot.state === 'levelComplete'" class="game-overlay modal-overlay">
            <div class="state-card victory-card"><span class="state-icon">⚑</span><span class="eyebrow">УРОВЕНЬ ПРОЙДЕН</span><h2>{{ levelName }}</h2><p>Бонус за уровень начислен. Текущий счёт: <strong>{{ snapshot.score }}</strong></p><button class="primary-button" @click="game?.nextLevel()">Следующий уровень →</button><button class="secondary-button" @click="game?.toTitle()">В главное меню</button></div>
          </div>

          <div v-if="snapshot.state === 'victory'" class="game-overlay modal-overlay">
            <div class="state-card victory-card"><span class="state-icon">★</span><span class="eyebrow">СОКРОВИЩЕ НАЙДЕНО</span><h2>Золото Флинта — ваше!</h2><p>Финальный счёт: <strong>{{ snapshot.score }}</strong>. Результат {{ auth.state.user ? 'можно проверить в профиле' : 'можно сохранить после входа' }}.</p><button v-if="!auth.state.user" class="primary-button" @click="openAuth('login')">Войти и сохранить</button><button class="primary-button" @click="game?.restart()">Сыграть ещё раз</button><button class="secondary-button" @click="showLeaderboard">Таблица лидеров</button></div>
          </div>

          <div v-if="snapshot.state === 'gameOver'" class="game-overlay modal-overlay">
            <div class="state-card"><span class="state-icon danger">×</span><span class="eyebrow">ЖИЗНИ ЗАКОНЧИЛИСЬ</span><h2>Пираты оказались быстрее</h2><p>Счёт забега: <strong>{{ snapshot.score }}</strong>. Попробуйте прыгать на врагов сверху.</p><button class="primary-button" @click="game?.restart()">Попробовать снова</button><button class="secondary-button" @click="game?.toTitle()">В главное меню</button></div>
          </div>

          <div class="mobile-controls" aria-label="Сенсорное управление">
            <div><button aria-label="Влево" @pointerdown.prevent="virtualInput('left', true)" @pointerup="virtualInput('left', false)" @pointercancel="virtualInput('left', false)" @pointerleave="virtualInput('left', false)">←</button><button aria-label="Вправо" @pointerdown.prevent="virtualInput('right', true)" @pointerup="virtualInput('right', false)" @pointercancel="virtualInput('right', false)" @pointerleave="virtualInput('right', false)">→</button></div>
            <button class="jump-button" aria-label="Прыжок" @pointerdown.prevent="virtualInput('jump', true)" @pointerup="virtualInput('jump', false)" @pointercancel="virtualInput('jump', false)" @pointerleave="virtualInput('jump', false)">ПРЫЖОК</button>
          </div>
        </div>
        <div class="below-game"><span><kbd>A</kbd> <kbd>D</kbd> движение · <kbd>W</kbd> или <kbd>SPACE</kbd> прыжок · <kbd>P</kbd> пауза · <kbd>M</kbd> звук</span><span>Canvas / Phaser · {{ snapshot.fps || "—" }} FPS</span></div>
      </section>

      <section v-if="view === 'leaderboard'" class="content-page">
        <div class="page-heading"><div><span class="eyebrow">ЗАЛ СЛАВЫ</span><h1>Таблица лидеров</h1><p>Лучшие результаты, сохранённые на сервере.</p></div><button class="primary-button compact" @click="returnToGame">В игру →</button></div>
        <div class="paper-panel">
          <p v-if="loadingBoard" class="empty-state">Загружаем результаты…</p>
          <div v-else class="table-wrap"><table><thead><tr><th>Место</th><th>Игрок</th><th>Рекорд</th><th>Уровень</th><th>Достижения</th></tr></thead><tbody><tr v-for="entry in leaderboard" :key="entry.username" :class="{ current: entry.username === auth.state.user?.username }"><td><span class="rank">{{ entry.rank }}</span></td><td><strong>{{ entry.username }}</strong><span v-if="entry.username === auth.state.user?.username" class="you-label">ВЫ</span></td><td>{{ entry.best_score.toLocaleString('ru-RU') }}</td><td>{{ entry.current_level }} / 3</td><td>{{ entry.achievements_count }} / 5</td></tr></tbody></table><p v-if="!leaderboard.length" class="empty-state">Пока нет результатов — станьте первым.</p></div>
        </div>
      </section>

      <section v-if="view === 'profile' && auth.state.user" class="content-page">
        <div class="page-heading"><div><span class="eyebrow">ЛИЧНОЕ ДЕЛО</span><h1>{{ auth.state.user.username }}</h1><p>На корабле с {{ new Date(auth.state.user.created_at).toLocaleDateString('ru-RU') }}</p></div><button class="primary-button compact" @click="returnToGame">Продолжить →</button></div>
        <div class="profile-grid">
          <div class="paper-panel stats-panel"><h2>Статистика</h2><div class="big-stat"><span>ЛУЧШИЙ СЧЁТ</span><strong>{{ (progress?.best_score || 0).toLocaleString('ru-RU') }}</strong></div><div class="stat-row"><span>Открыто уровней</span><strong>{{ progress?.current_level || 1 }} / 3</strong></div><div class="stat-row"><span>Версия сохранения</span><strong>#{{ progress?.version || 1 }}</strong></div><div class="stat-row"><span>Последняя синхронизация</span><strong>{{ progress ? new Date(progress.updated_at).toLocaleString('ru-RU') : '—' }}</strong></div></div>
          <div class="paper-panel"><h2>Достижения <small>{{ progress?.achievements.length || 0 }} / 5</small></h2><div class="achievements"><div v-for="(item, key) in achievementLabels" :key="key" class="achievement" :class="{ locked: !progress?.achievements.includes(key) }"><span>{{ item.icon }}</span><div><strong>{{ item.title }}</strong><p>{{ item.description }}</p></div><b>{{ progress?.achievements.includes(key) ? '✓' : '—' }}</b></div></div></div>
        </div>
      </section>
    </main>

    <div v-if="authOpen" class="auth-backdrop" @click.self="authOpen = false">
      <form class="auth-card" @keydown.stop @keyup.stop @submit.prevent="submitAuth">
        <button type="button" class="close-button" aria-label="Закрыть" @click="authOpen = false">×</button>
        <span class="eyebrow">{{ authMode === 'login' ? 'С ВОЗВРАЩЕНИЕМ' : 'НОВЫЙ ЧЛЕН КОМАНДЫ' }}</span>
        <h2>{{ authMode === 'login' ? 'Вход в профиль' : 'Создать аккаунт' }}</h2>
        <p>{{ authMode === 'login' ? 'Продолжите приключение с сохранённого места.' : 'Сохраняйте рекорды и соревнуйтесь с другими игроками.' }}</p>
        <label>Имя игрока<input v-model="username" required minlength="3" maxlength="24" pattern="[A-Za-z0-9_\-]+" autocomplete="username" placeholder="jim_hawkins" /></label>
        <label>Пароль<input v-model="password" required :minlength="authMode === 'register' ? 8 : 1" maxlength="64" :type="'password'" :autocomplete="authMode === 'register' ? 'new-password' : 'current-password'" placeholder="Минимум 8 символов" /></label>
        <p v-if="authError" class="form-error" role="alert">{{ authError }}</p>
        <button class="primary-button" :disabled="busy">{{ busy ? 'Подождите…' : authMode === 'login' ? 'Войти' : 'Зарегистрироваться' }}</button>
        <button type="button" class="switch-auth" @click="authMode = authMode === 'login' ? 'register' : 'login'; authError = ''">{{ authMode === 'login' ? 'Нет аккаунта? Зарегистрироваться' : 'Уже есть аккаунт? Войти' }}</button>
        <small class="security-note">Пароль отправляется по соединению и хранится на сервере только в bcrypt-хэше.</small>
      </form>
    </div>

    <div v-if="toast" class="toast" role="status">{{ toast }}</div>
  </div>
</template>
