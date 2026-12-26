import { expect, test } from '@playwright/test';

async function probe(page: import('@playwright/test').Page) {
  return page.evaluate(() => window.__gameProbe!());
}

test('полный игровой цикл и управление без ошибок консоли', async ({ page }, testInfo) => {
  const errors: string[] = [];
  const missing: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('response', (response) => { if (response.status() === 404) missing.push(response.url()); });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.waitForFunction(() => window.__GAME_READY__ === true);
  await expect(page.getByRole('button', { name: 'НАЧАТЬ ПРИКЛЮЧЕНИЕ' })).toBeVisible();
  await page.screenshot({ path: `docs/evidence/${testInfo.project.name}-01-title.png`, fullPage: true });

  await page.keyboard.press('Space');
  await expect.poll(async () => (await probe(page)).state).toBe('playing');
  const startX = (await probe(page)).playerX;
  await page.keyboard.down('d');
  await page.waitForTimeout(650);
  await page.keyboard.up('d');
  expect((await probe(page)).playerX).toBeGreaterThan(startX + 30);
  await page.keyboard.down('Space');
  await page.waitForTimeout(180);
  expect((await probe(page)).playerY).toBeLessThan(570);
  await page.keyboard.up('Space');
  await page.screenshot({ path: `docs/evidence/${testInfo.project.name}-02-gameplay.png`, fullPage: true });

  await page.keyboard.press('p');
  await expect(page.getByRole('heading', { name: 'Пауза' })).toBeVisible();
  const pausedX = (await probe(page)).playerX;
  await page.keyboard.down('d');
  await page.waitForTimeout(250);
  await page.keyboard.up('d');
  expect((await probe(page)).playerX).toBe(pausedX);
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await expect.poll(async () => (await probe(page)).state).toBe('playing');
  const muted = (await probe(page)).muted;
  await page.getByRole('button', { name: muted ? 'Включить звук' : 'Выключить звук' }).click();
  expect((await probe(page)).muted).toBe(!muted);

  await page.evaluate(() => window.__gameTest!.finishLevel());
  await expect(page.getByText('УРОВЕНЬ ПРОЙДЕН', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Следующий уровень →' }).click();
  await expect.poll(async () => (await probe(page)).level).toBe(2);
  await page.evaluate(() => window.__gameTest!.finishLevel());
  await page.getByRole('button', { name: 'Следующий уровень →' }).click();
  await expect.poll(async () => (await probe(page)).level).toBe(3);
  await page.screenshot({ path: `docs/evidence/${testInfo.project.name}-03-busy.png`, fullPage: true });
  await page.evaluate(() => window.__gameTest!.finishLevel());
  await expect(page.getByRole('heading', { name: 'Золото Флинта — ваше!' })).toBeVisible();
  await page.screenshot({ path: `docs/evidence/${testInfo.project.name}-04-victory.png`, fullPage: true });

  await page.getByRole('button', { name: 'Сыграть ещё раз' }).click();
  await expect.poll(async () => (await probe(page)).state).toBe('playing');
  for (let hit = 0; hit < 3; hit += 1) {
    const livesBefore = (await probe(page)).lives;
    await page.evaluate(() => window.__gameTest!.damage());
    await expect.poll(async () => (await probe(page)).lives).toBe(livesBefore - 1);
    await page.waitForTimeout(1450);
  }
  await expect(page.getByText('ЖИЗНИ ЗАКОНЧИЛИСЬ', { exact: true })).toBeVisible();
  await page.screenshot({ path: `docs/evidence/${testInfo.project.name}-05-gameover.png`, fullPage: true });
  await page.getByRole('button', { name: 'Попробовать снова' }).click();
  await expect.poll(async () => (await probe(page)).lives).toBe(3);
  expect((await probe(page)).score).toBe(0);
  expect(errors).toEqual([]);
  expect(missing).toEqual([]);
});

test('регистрация, сохранение, F5, профиль и лидерборд', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page.getByRole('button', { name: 'Нет аккаунта? Зарегистрироваться' }).click();
  const username = `qa_${Date.now()}`;
  await page.getByLabel('Имя игрока').fill(username);
  await page.getByLabel('Пароль').fill('test-password-123');
  await page.getByRole('button', { name: 'Зарегистрироваться', exact: true }).click();
  await expect(page.getByText(username, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'НАЧАТЬ ПРИКЛЮЧЕНИЕ' }).click();
  await page.evaluate(() => window.__gameTest!.finishLevel());
  await expect(page.getByText('Прогресс сохранён на сервере')).toBeVisible();
  await page.reload();
  await page.waitForFunction(() => window.__GAME_READY__ === true);
  await page.getByRole('button', { name: 'Профиль', exact: true }).click();
  await expect(page.getByText('2 / 3', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Лидеры', exact: true }).click();
  await expect(page.locator('tbody tr').first()).toBeVisible();
  const top = await page.evaluate(async () => (await fetch('/api/leaderboard')).json());
  expect(await page.locator('tbody tr').count()).toBe(top.length);
  await expect(page.locator('tbody tr').first()).toContainText(top[0].username);
});

test('мобильное разрешение и экранное управление', async ({ browser, browserName }) => {
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:7100', viewport: { width: 390, height: 844 }, isMobile: browserName === "chromium", hasTouch: true, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto('/');
  await page.waitForFunction(() => window.__GAME_READY__ === true);
  await page.getByRole('button', { name: 'НАЧАТЬ ПРИКЛЮЧЕНИЕ' }).click();
  const right = page.getByRole('button', { name: 'Вправо', exact: true });
  await expect(right).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator('canvas')).toBeVisible();
  const startX = (await probe(page)).playerX;
  await right.dispatchEvent('pointerdown');
  await page.waitForTimeout(400);
  await right.dispatchEvent('pointerup');
  expect((await probe(page)).playerX).toBeGreaterThan(startX);
  await page.screenshot({ path: `docs/evidence/${browserName}-06-mobile.png`, fullPage: true });
  await context.close();
});


test('разрешение 1920×1080 не ломает компоновку', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  await page.waitForFunction(() => window.__GAME_READY__ === true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'НАЧАТЬ ПРИКЛЮЧЕНИЕ' }).click();
  await expect.poll(async () => (await probe(page)).state).toBe('playing');
  await page.screenshot({ path: `docs/evidence/${testInfo.project.name}-07-1920.png`, fullPage: true });
});
