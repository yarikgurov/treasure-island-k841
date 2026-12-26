import {chromium} from 'playwright';
const browser=await chromium.launch();
try {
const p=await browser.newPage({viewport:{width:1366,height:768}});
p.on('pageerror',console.error);
p.on('console',m=>{if(m.type()==='error')console.log(m.text())});
await p.goto('http://127.0.0.1:7100/');
await p.waitForFunction(()=>window.__GAME_READY__);
await p.screenshot({path:'docs/evidence/intro.png'});
await p.locator('.start-button').click();
for (const [j,starts] of [[1,[610,1100,1600,2120,2650]],[2,[452,900,1270,1620,1965,2480,3050]],[3,[414,780,1135,1460,1760,2100,2640,2980,3370]]]){
 await p.waitForFunction(n=>window.__gameProbe().state==='playing'&&window.__gameProbe().level===n,j);
 await p.keyboard.down('ArrowRight');
 await p.waitForTimeout(500);
 await p.screenshot({path:'docs/evidence/play'+j+'.png'});
 let k=0,t=0,lastX=0,lastLives=3;
 const end=Date.now()+32000;
 while(Date.now()<end){
  const {playerX:x,playerY:y,lives,score,state}=await p.evaluate(()=>window.__gameProbe());
  if(lives!==lastLives || state!=='playing'||x<lastX-100) console.log({j,x,y,lives,score,state});
  if(state!=='playing')break;
  if(x<lastX-100){k=0;t=0;}
  if(x>=starts[k] && x>=t+30){await p.keyboard.up('ArrowUp');await p.waitForTimeout(40);await p.keyboard.down('ArrowUp');t=x; console.log('jump',j,x,y);k++;}
  lastX=x;lastLives=lives;
  await p.waitForTimeout(25);
 }
 await p.keyboard.up('ArrowRight');await p.keyboard.up('ArrowUp');
 const s=await p.evaluate(()=>window.__gameProbe());
 console.log(s);
 if(s.state==='victory' && j===3) { await p.screenshot({path:'docs/evidence/won.png'});break;}
 if(s.state!=='levelComplete')throw Error('Не пройден уровень '+j);
 await p.getByText('Следующий уровень →').click();
}
}finally{await browser.close()}
