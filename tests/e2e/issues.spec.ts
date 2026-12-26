import { test, expect, type Page } from '@playwright/test';

const probe = (page: Page) => page.evaluate(() => window.__gameProbe!());
const start = async (page:Page) => {
  await page.locator('.start-button').click();
  await expect.poll(async () => (await probe(page)).state).toBe('playing');
};
const finish = async (page:Page) => {
  await page.evaluate(() => window.__gameTest!.finishLevel());
  await expect(page.locator('.state-card')).toBeVisible();
};
const next = async (page:Page) => {
  await page.getByText('Следующий уровень →').click();
  await expect.poll(async () => (await probe(page)).state).toBe('playing');
};
async function signup(page:Page, user:string) {
  await page.locator('.outline-button').click();
  await page.locator('.switch-auth').click();
  await page.getByLabel('Имя игрока').fill(user);
  await page.getByLabel('Пароль').fill('qa-island-2026');
  await page.locator('.auth-card .primary-button').click();
  await expect(page.locator('.user-chip')).toHaveText(user);
  await expect(page.locator('.auth-card')).toHaveCount(0);
}
test.beforeEach(async ({page}) => {
  await page.setViewportSize({width:1366,height:768});
  await page.goto('/',{waitUntil:'domcontentloaded'});
  await page.locator('.start-button:enabled').waitFor();
  await page.waitForTimeout(300);
});
test('BUG-02 Ввод пробела в форме',async ({page})=>{
  await page.locator('.outline-button').click();
  await page.getByLabel('Пароль').pressSequentially('a b',{delay:80});
  await page.waitForTimeout(250);
  const state=(await probe(page)).state;
  console.log('BUG-02 state:',state);
  expect(state).toBe('title');
  await expect(page.getByLabel('Пароль')).toHaveValue('a b');
});
test('BUG-03 Пауза при переходе в рекорды',async ({page})=>{
  await start(page);
  await page.getByText('Лидеры',{exact:true}).click();
  const state=(await probe(page)).state;
  console.log('BUG-03 state:',state);
  expect(state).toBe('paused');
});
test('BUG-04 Поле целиком на ноутбуке',async ({page})=>{
  const bottom=await page.locator('.game-frame').evaluate(e=>e.getBoundingClientRect().bottom);
  console.log('BUG-04 bottom:',bottom,'viewport: 768');
  expect(bottom).toBeLessThanOrEqual(768);
});
test('BUG-05 Кнопки финала на узком экране',async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await start(page);
  for(let n=1;n<=3;n++){await finish(page); if(n<3)await next(page);}
  const gap = await page.locator('.state-card .secondary-button').evaluate(e=>e.getBoundingClientRect().bottom-e.closest('.game-frame')!.getBoundingClientRect().bottom);
  console.log('BUG-05 overflow:',gap);
  expect(gap).toBeLessThanOrEqual(0);
});
test('BUG-06 Гостевая победа и новый профиль',async({page})=>{
  await start(page);
  for(let n=1;n<=3;n++){await finish(page); if(n<3)await next(page);}
  const puts:number[]=[];
  page.on('response',r=>{if(r.request().method()==='PUT')puts.push(r.status());});
  await signup(page,'finish_'+Date.now());
  await page.getByText('Профиль',{exact:true}).click();
  await page.waitForTimeout(400);
  const score=await page.locator('.big-stat strong').textContent();
  console.log('BUG-06 PUT:',puts,'score:',score);
  expect(score?.replace(/\s/g,'')).toBe('2400');
});
test('BUG-07 Падение во второй бухте',async({page})=>{
  await start(page); await finish(page); await next(page);
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(()=>window.__gameProbe!().playerX>=1020,null,{timeout:10000});
  await page.keyboard.up('ArrowRight'); await page.waitForTimeout(1100);
  const {playerX,playerY,lives}=await probe(page);
  console.log('BUG-07 x,y,lives:',playerX,playerY,lives);
  expect(playerX).toBeLessThan(200);
  expect(lives).toBeLessThan(3);
});
test('Две вкладки, конфликт, перезапуск браузера и вход',async ({page,context,browserName,playwright})=>{
  const user='crew_'+Date.now();
  await page.locator('.outline-button').click();
  await page.locator('.switch-auth').click();
  await page.screenshot({path:'docs/evidence/'+browserName+'-register.png'});
  await page.getByLabel('Имя игрока').fill(user);
  await page.getByLabel('Пароль').fill('qa-island-2026');
  await page.locator('.auth-card .primary-button').click();
  await expect(page.locator('.auth-card')).toHaveCount(0);
  const tab=await context.newPage();
  await tab.goto('/');
  await expect(tab.locator('.user-chip')).toHaveText(user);
  await start(tab);
  await start(page); await finish(page);
  await expect(page.getByText('Прогресс сохранён на сервере')).toBeVisible();
  const statuses:number[]=[];
  tab.on('response', r=>{if(r.request().method()==='PUT')statuses.push(r.status());});
  await finish(tab);
  await expect(tab.getByText('Прогресс сохранён на сервере')).toBeVisible();
  expect(statuses).toEqual([409,200]);
  await tab.getByText('Профиль',{exact:true}).click();
  await expect(tab.locator('.big-stat strong')).toHaveText('800');
  await expect(tab.getByText('#3',{exact:true})).toBeVisible();
  await tab.waitForTimeout(4300);
  await tab.screenshot({path:'docs/evidence/'+browserName+'-profile.png',fullPage:true});
  await context.close();
  const fresh=await playwright[browserName].launch();
  try{
    const p=await fresh.newPage();
    await p.goto('http://127.0.0.1:7100/');
    await p.locator('.outline-button').click();
    await p.getByLabel('Имя игрока').fill(user);
    await p.getByLabel('Пароль').fill('qa-island-2026');
    await p.locator('.auth-card .primary-button').click();
    await expect(p.locator('.auth-card')).toHaveCount(0);
    await p.getByText('Профиль',{exact:true}).click();
    await expect(p.locator('.big-stat strong')).toHaveText('800');
    await expect(p.getByText('#3',{exact:true})).toBeVisible();
    console.log(browserName,'PUT',statuses,'new browser login: 800, v3',fresh.version());
  } finally {await fresh.close();}
});
