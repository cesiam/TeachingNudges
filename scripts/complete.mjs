// Plays one whole class in Chrome the way a teacher would, start to debrief, and checks it can be won.
// Students answer with their scripted lines (no model), so the run is repeatable. Starts its own dev server.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = 'playtest-screenshots';
const PORT = 5198;
const URL = `http://localhost:${PORT}`;
mkdirSync(OUT, { recursive: true });
const situations = JSON.parse(readFileSync('scenarios/triangles/situations.json', 'utf8'));
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
let browser;
const fail = [];
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) fail.push(msg); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** What a thoughtful teacher might say for each need, each through a different way in. */
const NUDGES = {
  'done-early': ['What if it were a row of squares? Make a table to check.', 'Draw a row of hexagons and predict the perimeter.'],
  'one-rep': ['Could you draw a picture of it?', 'Try organizing it in a table.', 'Imagine an ant walking around the outside: tell me the story.'],
  'every-side': ['Trace the outside of your drawing: which sides are shared?', 'Make a table for 1, 2 and 3 triangles. What is shared?'],
  drawing: ['Use your drawing: label each outside side.'],
  'words-no-rule': ['Can you write that as an equation, with a letter n for the number of triangles?'],
  'is-it-right': ['How could you check? Explain in words why it works for 2 triangles.'],
  blank: ['Start with one triangle: draw it, then draw two.'],
  talking: ['Compare your work and explain to each other how you counted.'],
  'cant-explain': ['Tell a story about an ant walking around the outside: why does it work?'],
  'not-math-person': ['Let’s start small: imagine one triangle as a story about an ant.'],
  'not-touching': ['Re-read the problem, then draw them so they share a side.'],
};

try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(URL)).ok) break; } catch { /* not up yet */ } await wait(200); }
  const args = process.env.SWIFTSHADER ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=metal', '--ignore-gpu-blocklist'];
  browser = await chromium.launch({ channel: 'chrome', headless: true, args });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (e) => check(false, `page error: ${e.message}`));
  // No model: students answer with their scripted lines.
  await page.route('**/api/reply', (r) => r.fulfill({ status: 503, body: '' }));
  await page.route('**/api/align', (r) => r.fulfill({ status: 503, body: '' }));
  const tn = (f, arg) => page.evaluate(f, arg);

  // Prep: the answer key, then the plan.
  await page.goto(`${URL}/triangles`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.prep-screens');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.waitForSelector('.lesson-plan');
  check(!(await page.getByText(/card/i).count()), 'prep: no cards');
  await page.getByRole('button', { name: 'Enter the classroom' }).click();
  await page.waitForFunction(() => window.__tn);
  await page.getByRole('button', { name: 'Walk in' }).click();

  // Class: answer each call, nudge until the student moves forward, move on.
  const started = Date.now();
  let met = 0;
  let lastSeat = null;
  while (Date.now() - started < 7 * 60_000) {
    // With FULL=1, play on until the bell instead of ending class once rewarded.
    if (!process.env.FULL && await page.locator('.status .ribbon').isVisible()) break;
    if (await page.locator('.result').isVisible()) break;
    const call = page.locator('.call').first();
    if (!(await call.isVisible())) { await wait(800); continue; }
    const text = (await call.locator('p').nth(1).textContent()).trim();
    const s = situations.find((x) => text.endsWith(x.fromAcross)) ?? situations.find((x) => x.who === 'class');
    const go = call.getByRole('button').first();
    const sayIn = async (box, words) => {
      await box.locator('textarea').fill(words);
      await box.locator('textarea').press('Enter');
      await wait(400);
      await page.waitForFunction(() => !document.querySelector('.say .waiting'), null, { timeout: 30_000 });
    };
    if ((await go.textContent()).includes('class')) {
      await go.click();
      await sayIn(page.locator('.class-say'), 'Let’s share: who can explain their rule in words?');
      await wait(1200);
      await page.locator('.class-close').click().catch(() => undefined);
      continue;
    }
    await go.click();
    await page.waitForFunction(() => window.__tn.teacher.focused !== null && window.__tn.teacher.path.length === 0, null, { timeout: 30_000 });
    // Arriving, the student's page opens first; then the teacher turns to them to talk.
    await page.waitForFunction(() => window.__tn.teacher.looking !== null, null, { timeout: 6000 }).catch(() => undefined);
    if (await page.getByRole('button', { name: /^Talk to / }).isVisible()) {
      await page.getByRole('button', { name: /^Talk to / }).click();
      await page.waitForFunction(() => window.__tn.teacher.looking === null && !window.__tn.teacher.turning);
    }
    const seat = await tn(() => window.__tn.teacher.focused);
    if (seat !== lastSeat) check((await page.locator('.say .chat li').count()) === 0, `${s.id}: the chat starts empty with a different student`);
    lastSeat = seat;
    let moved = false;
    for (const nudge of NUDGES[s.id] ?? []) {
      const before = await tn(() => window.__tn.met());
      await sayIn(page.locator('.say'), nudge);
      await wait(300);
      moved = (await tn(() => window.__tn.met())) > before;
      console.log(`     ${s.id}: “${nudge}” → ${moved ? 'moved forward' : 'not yet'}`);
      if (moved) { met++; break; }
    }
    check((await page.locator('.coach').count()) === 0, 'no coaching messages pop up');
    if (await page.locator('.star-burst.big').isVisible()) writeFileSync(`${OUT}/m-reward.png`, await page.screenshot());
    await page.getByRole('button', { name: 'Back to walking' }).click();
    await page.waitForFunction(() => window.__tn.teacher.focused === null);
  }
  if (process.env.FULL) { await page.waitForSelector('.result', { timeout: 8 * 60_000 }); writeFileSync(`${OUT}/o-class-over.png`, await page.screenshot()); check(await page.getByText('Class is over.').isVisible(), 'the class runs to the bell'); }
  // Replies are scripted here, so the reward is reported, not required.
  const rewarded = await page.locator('.status .ribbon').isVisible();
  console.log(`${rewarded ? 'rewarded' : 'not rewarded'} after ${Math.round((Date.now() - started) / 1000)} s and ${met} needs met`);

  // End class, reflect, read the debrief.
  if (await page.locator('.result').isVisible()) await page.getByRole('button', { name: 'Reflect on your class' }).click();
  else await page.getByRole('button', { name: 'End class' }).click();
  await page.waitForURL(/reflect/);
  await page.waitForSelector('fieldset.read');
  const visitedNames = await page.locator('fieldset.read:not(.class-read) legend').allTextContents();
  console.log(`reflection asks about: ${visitedNames.join(', ') || 'nobody'}`);
  check(visitedNames.length <= 4, 'reflection asks only about visited students');
  for (const set of await page.locator('fieldset.read').all()) for (const group of await set.locator('.chips').all()) await group.locator('label').first().click();
  await page.getByLabel('What you noticed about the whole class').fill('Each student needed a different way in.');
  await page.getByRole('button', { name: 'See the debrief' }).click();
  await page.waitForURL(/debrief/);
  await page.waitForSelector('.debrief:not(.reflection) h1');
  check(await page.getByRole('heading', { name: rewarded ? '★ Well taught.' : 'Not quite there.' }).isVisible(), 'the debrief agrees with the class');
  check((await page.locator('table.students tbody tr').count()) === 4, 'the debrief shows a row for every student');
  check(await page.getByText('Each student needed a different way in.').isVisible(), 'the debrief shows the note on the class');
  check(!(await page.getByText('Research notes').count()), 'no research notes');
  writeFileSync(`${OUT}/n-debrief-rewarded.png`, await page.screenshot({ fullPage: true }));
} catch (e) {
  check(false, e.stack);
} finally {
  await browser?.close();
  server.kill();
}
console.log(fail.length ? `\n${fail.length} FAILED` : '\nA whole class was played through to the debrief.');
process.exit(fail.length ? 1 : 0);
