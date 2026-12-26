import { expect, test, type Page } from '@playwright/test';

async function registerThroughUi(page: Page, username: string): Promise<void> {
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page.getByRole('button', { name: 'Нет аккаунта? Зарегистрироваться' }).click();
  await page.getByLabel('Имя игрока').fill(username);
  await page.getByLabel('Пароль').fill('test-password-123');
  await page.getByRole('button', { name: 'Зарегистрироваться', exact: true }).click();
  await expect(page.locator('.user-chip')).toHaveText(username);
}


test('результат гостя сохраняется после регистрации', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'НАЧАТЬ ПРИКЛЮЧЕНИЕ' }).click();
  await page.evaluate(() => window.__gameTest!.finishLevel());
  await expect(page.getByText('УРОВЕНЬ ПРОЙДЕН', { exact: true })).toBeVisible();
  await registerThroughUi(page, `guest_${Date.now()}`);
  await page.getByRole('button', { name: 'Профиль', exact: true }).click();
  await expect(page.locator('.big-stat strong')).toHaveText('800');
});

test('pointercancel останавливает сенсорное движение', async ({ browser, browserName }) => {
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:7100', viewport: { width: 390, height: 844 }, isMobile: browserName === 'chromium', hasTouch: true });
  const page = await context.newPage();
  await page.goto('/');
  await page.getByRole('button', { name: 'НАЧАТЬ ПРИКЛЮЧЕНИЕ' }).click();
  const right = page.getByRole('button', { name: 'Вправо', exact: true });
  await right.dispatchEvent('pointerdown');
  await page.waitForTimeout(250);
  await right.dispatchEvent('pointercancel');
  await page.waitForTimeout(100);
  const stoppedX = await page.evaluate(() => window.__gameProbe!().playerX);
  await page.waitForTimeout(450);
  expect(await page.evaluate(() => window.__gameProbe!().playerX)).toBe(stoppedX);
  await context.close();
});

test('повреждённая оффлайн-очередь очищается без ошибки', async ({ page }) => {
  await page.goto('/');
  await registerThroughUi(page, `offline_${Date.now()}`);
  const key = await page.evaluate(async () => {
    const headers = {Authorization:'Bearer '+JSON.parse(localStorage.getItem('treasure-tokens')!).access_token};
    return 'treasure-offline-progress:'+(await (await fetch('/api/me',{headers})).json()).id;
  });
  await page.evaluate(k => localStorage.setItem(k, '{broken-json'),key);
  await page.reload();
  await page.getByRole('button', { name: 'Профиль', exact: true }).click();
  await expect(page.locator('.big-stat strong')).toHaveText('0');
  expect(await page.evaluate(k => localStorage.getItem(k),key)).toBeNull();
  await expect(page.getByText('Не удалось обновить профиль')).toHaveCount(0);
});

test('оффлайн-прогресс не переносится в другой аккаунт', async ({ page }) => {
  await page.goto('/');
  await registerThroughUi(page, `owner_${Date.now()}`);
  await page.evaluate(() => localStorage.setItem('treasure-offline-progress', JSON.stringify({ current_level: 2, score: 5000, achievements: ['first_coin'], expected_version: 1 })));
  await page.getByRole('button', { name: 'Выйти', exact: true }).click();
  await registerThroughUi(page, `other_${Date.now()}`);
  await page.getByRole('button', { name: 'Профиль', exact: true }).click();
  await expect(page.locator('.big-stat strong')).toHaveText('0');
});


test('реальный оффлайн-сбой ставит прогресс в очередь и синхронизирует его', async ({ page, context }) => {
  await page.goto('/');
  await registerThroughUi(page, `network_${Date.now()}`);
  await page.getByRole('button', { name: 'НАЧАТЬ ПРИКЛЮЧЕНИЕ' }).click();
  await context.setOffline(true);
  await page.evaluate(() => window.__gameTest!.finishLevel());
  await expect(page.getByText(/Нет соединения.*очереди/)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText('Оффлайн-прогресс синхронизирован')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Профиль', exact: true }).click();
  await expect(page.locator('.big-stat strong')).toHaveText('800');
});
