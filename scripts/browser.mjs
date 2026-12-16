import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const base = process.env.GAME_URL || 'http://localhost:4305';
const out = fileURLToPath(new URL('../artifacts/', import.meta.url));
const key = 'bear-math-24-save-v1';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
const checks = [];
const contexts = [];
const check = (name, condition) => { assert.ok(condition, name); checks.push(name); console.log('PASS', name); };
async function setup(viewport = { width: 1440, height: 900 }, extra = {}) {
  const context = await browser.newContext({ viewport, ...extra });
  contexts.push(context);
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(`pageerror ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') errors.push(`console ${message.text()}`); });
  page.on('response', response => { if (response.status() >= 400) errors.push(`HTTP ${response.status()} ${response.url()}`); });
  await page.goto(base, { waitUntil: 'networkidle' });
  return page;
}
async function readNumbers(page) {
  return page.locator('.num-card .num-value').allTextContents().then(list => list.map(Number));
}
function solve24(numbers) {
  const EPS = 1e-9;
  const search = (items) => {
    if (items.length === 1) return Math.abs(items[0].value - 24) < EPS ? items[0].text : null;
    for (let a = 0; a < items.length; a += 1) {
      for (let b = 0; b < items.length; b += 1) {
        if (a === b) continue;
        const left = items[a], right = items[b];
        const rest = items.filter((_, i) => i !== a && i !== b);
        const combos = [
          { value: left.value + right.value, text: `(${left.text}+${right.text})` },
          { value: left.value - right.value, text: `(${left.text}-${right.text})` },
          { value: left.value * right.value, text: `(${left.text}*${right.text})` },
        ];
        if (Math.abs(right.value) > EPS) combos.push({ value: left.value / right.value, text: `(${left.text}/${right.text})` });
        for (const combo of combos) {
          const result = search([...rest, { value: combo.value, text: combo.text }]);
          if (result) return result;
        }
      }
    }
    return null;
  };
  return search(numbers.map(value => ({ value, text: String(value) })));
}
try {
  await mkdir(out, { recursive: true });
  const desktop = await setup();
  check('desktop loads title', await desktop.title().then(t => t.includes('24点')));
  check('desktop has no horizontal overflow', await desktop.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  check('four number cards visible', await desktop.locator('.num-card').count() === 4);
  check('bear image loads', await desktop.locator('.companion img').evaluate(el => el.complete && el.naturalWidth > 0));
  const numbers = await readNumbers(desktop);
  check('numbers are within 1-13', numbers.every(n => n >= 1 && n <= 13 && Number.isInteger(n)));
  check('puzzle is solvable by oracle', solve24(numbers) !== null);
  await desktop.locator('.num-card').first().click();
  const firstValue = numbers[0];
  check('clicking number card inserts digit', await desktop.locator('#expr').inputValue().then(v => v.includes(String(firstValue))));
  await desktop.locator('[data-action="clear"]').click();
  check('clear empties input', await desktop.locator('#expr').inputValue().then(v => v === ''));
  await desktop.locator('[data-insert="("]').click();
  await desktop.locator('[data-insert=")"]').click();
  check('pad inserts operators', await desktop.locator('#expr').inputValue().then(v => v === '()'));
  await desktop.locator('[data-action="backspace"]').click();
  check('backspace removes one char', await desktop.locator('#expr').inputValue().then(v => v === '('));
  await desktop.locator('[data-action="clear"]').click();
  await desktop.locator('#expr').fill('1+1+1+1');
  await desktop.locator('#verify').click();
  check('wrong expression shows error message', await desktop.locator('#message').getAttribute('class').then(v => v.includes('error')));
  const solution = solve24(numbers);
  await desktop.locator('#expr').fill(solution);
  await desktop.locator('#verify').click();
  check('correct solution shows success', await desktop.locator('#message').getAttribute('class').then(v => v.includes('success')));
  await desktop.waitForTimeout(1700);
  const saved = await desktop.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  check('streak best persisted in localStorage', saved && saved.bestStreak === 1);
  check('new round deals fresh puzzle', await desktop.locator('#expr').inputValue().then(v => v === '') && await desktop.locator('.num-card').count() === 4);
  await desktop.locator('#hint').click();
  check('hint reveals a solution message', await desktop.locator('#message').textContent().then(t => t.includes('提示') && t.includes('24')));
  check('hint button disables after use', await desktop.locator('#hint').isDisabled());
  await desktop.locator('#new-round').click();
  check('new round button deals fresh state', await desktop.locator('#hint').isEnabled());
  await desktop.locator('#daily-round').click();
  check('daily challenge displays its UTC+8 date', await desktop.locator('.eyebrow').textContent().then(t => t.includes('每日题') && /\d{4}-\d{2}-\d{2}/u.test(t)));
  const fixedDaily = await desktop.locator('.num-card').evaluateAll(cards => cards.map(card => card.textContent?.trim()).join(','));
  await desktop.locator('#daily-round').click();
  check('restarting daily challenge keeps the same four numbers', await desktop.locator('.num-card').evaluateAll((cards, expected) => cards.map(card => card.textContent?.trim()).join(',') === expected, fixedDaily));
  await desktop.locator('#new-round').click();
  for (let round = 0; round < 10; round += 1) await desktop.locator('#new-round').click();
  await desktop.locator('#expr').focus();
  await desktop.keyboard.press('1');
  check('ten consecutive round changes leave only one keyboard listener', await desktop.locator('#expr').inputValue().then(value => value.length === 1));
  await desktop.screenshot({ path: `${out}/desktop-1440.png`, fullPage: true });
  const mobile = await setup({ width: 390, height: 844 }, { isMobile: true, hasTouch: true });
  check('mobile 390 has no horizontal overflow', await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await mobile.locator('.num-card').first().tap();
  check('touch inserts digit on mobile', await mobile.locator('#expr').inputValue().then(v => v.length > 0));
  await mobile.screenshot({ path: `${out}/mobile-390.png`, fullPage: true });
  const small = await setup({ width: 360, height: 844 }, { isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  check('360 layout stays within page', await small.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  check('reduced motion disables transitions', await small.locator('.num-card').first().evaluate(el => getComputedStyle(el).transitionDuration === '0s'));
  await small.screenshot({ path: `${out}/mobile-360.png`, fullPage: true });
  check('no pageerror, console errors or failing resource responses', errors.length === 0);
  await writeFile(`${out}/smoke-results.json`, JSON.stringify({ base, passed: checks.length, checks, errors }, null, 2));
  console.log(`\n${checks.length} browser checks passed against ${base}. Artifacts: ${out}`);
} finally {
  await Promise.all(contexts.map(context => context.close()));
  await browser.close();
  if (errors.length) console.error(errors);
}
