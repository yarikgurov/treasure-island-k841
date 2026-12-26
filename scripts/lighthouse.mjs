import { writeFile } from 'node:fs/promises';
import lighthouse from 'lighthouse';
import { launch } from 'chrome-launcher';
import { chromium } from '@playwright/test';

const chrome = await launch({ chromePath: chromium.executablePath(), chromeFlags: ['--headless', '--disable-dev-shm-usage'] });
try {
  const result = await lighthouse('http://127.0.0.1:7110/', {
    port: chrome.port,
    output: ['json','html'],
    onlyCategories: ['performance', 'accessibility', 'best-practices'],
    logLevel: 'error',
  });
  if (!result) throw new Error('Lighthouse returned no result');
  await writeFile('docs/evidence/lighthouse.json', result.report[0], 'utf8');
  await writeFile('docs/evidence/lighthouse.html',result.report[1],'utf8');
  const scores = Object.fromEntries(Object.entries(result.lhr.categories).map(([key, value]) => [key, Math.round((value.score || 0) * 100)]));
  console.log(JSON.stringify(scores, null, 2));
} finally {
  await chrome.kill();
}
