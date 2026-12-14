// Plays the real app in Chrome and saves screenshots. Starts its own dev server.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import pngjs from 'pngjs';

const OUT = 'playtest-screenshots';
const PORT = 5199;
const URL = `http://localhost:${PORT}`;
mkdirSync(OUT, { recursive: true });
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
let browser;
const fail = [];
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) fail.push(msg); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(URL)).ok) break; } catch { /* not up yet */ } await wait(200); }
  const args = process.env.SWIFTSHADER ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=metal', '--ignore-gpu-blocklist'];
  browser = await chromium.launch({ channel: 'chrome', headless: true, args });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  // A stand-in for the browser's speech service, so transcription can be checked without a microphone.
  await page.addInitScript(() => {
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start() { setTimeout(() => this.onresult?.({ results: [Object.assign([{ transcript: 'what do you notice' }], { isFinal: true }), Object.assign([{ transcript: 'about the outside' }], { isFinal: false })] }), 300); }
      stop() { setTimeout(() => this.onend?.(), 50); }
      abort() {}
    };
  });
  page.on('pageerror', (e) => check(false, `page error: ${e.message}`));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(`console ${m.type()}: ${m.text()}`); });

  const shot = async (name, minColors = 300) => {
    const buf = await page.screenshot();
    writeFileSync(`${OUT}/${name}.png`, buf);
    const { data } = pngjs.PNG.sync.read(buf);
    const colors = new Set();
    for (let i = 0; i < data.length; i += 4 * 7) colors.add(((data[i] >> 2) << 12) | ((data[i + 1] >> 2) << 6) | (data[i + 2] >> 2));
    check(colors.size > minColors, `${name}.png has ${colors.size} distinct colors`);
  };

  for (const n of [2, 5]) {
    await page.goto(`${URL}/?books=${n}`, { waitUntil: 'networkidle' });
    await wait(2200);
    check((await page.locator('.book').count()) === n, `?books=${n} shows ${n} books`);
    check((await page.locator('.question').count()) === (n >= 4 ? 1 : 0), `question card ${n >= 4 ? 'shown' : 'hidden'} at ${n} books`);
    check(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth), 'hero does not scroll');
    await shot(`hero-books-${n}`, 20);
  }
  await page.getByText('Show me').click();
  await wait(300);
  await shot('hero-explanation', 20);
  await page.locator('dialog button').click();
  await page.getByText('Let me think').click();
  check((await page.locator('.question').count()) === 0, '"Let me think" closes the card');

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Add scenario' }).click();
  await page.getByLabel('Title').fill('Fractions on a number line');
  await page.getByLabel('Subject').fill('Math');
  await page.getByLabel('Teaching strategy').fill('Think-pair-share');
  await wait(1600); // let the opening drop finish
  const frame = () => page.locator('.stack svg').evaluate((e) => e.viewBox.baseVal.width);
  const w0 = await frame();
  await page.locator('dialog').getByRole('button', { name: 'Add scenario' }).click();
  await wait(450);
  const w1 = await frame();
  await shot('hero-zooming-out', 20);
  await wait(900);
  const w2 = await frame();
  check(w0 < w1 && w1 < w2, `adding a scenario zooms out smoothly (${Math.round(w0)}, ${Math.round(w1)}, ${Math.round(w2)})`);
  await page.reload({ waitUntil: 'networkidle' });
  await wait(2000);
  check((await page.locator('.book').count()) === 3 && (await page.locator('.book').last().textContent()).includes('Fractions'), 'an added book sits at the bottom and survives a reload');
  await shot('hero-added-book', 20);
  await page.locator('.book', { hasText: 'Fractions' }).click();
  await page.getByRole('button', { name: 'Remove' }).click();
  check((await page.locator('.book').count()) === 2, 'an added book can be removed');
  await wait(500);
  await page.locator('.book.soon').click();
  check(await page.locator('.tip').isVisible() && new global.URL(page.url()).pathname === '/', 'Seasons shows a tooltip and does not open');
  await page.locator('.book', { hasText: 'Triangles' }).click();
  const noStudents = async (where) => check(!/Abigail|Betty|Carl|Dave|doodler/i.test(await page.locator('main').innerText()), `no student information on ${where}`);
  await page.waitForSelector('.prep-screens');
  check(await page.getByText('Answer: 102.', { exact: false }).isVisible(), 'prep 1: today’s lesson opens with the answer key');
  await noStudents('prep 1');
  await page.getByRole('button', { name: 'Next' }).click();
  check(await page.getByText('Triangles in a Row', { exact: true }).isVisible() && await page.getByText('Support students who struggle as needed.').isVisible(), 'prep 2: the lesson plan');
  await noStudents('prep 4');
  await shot('j-prep', 150);
  await page.getByRole('button', { name: 'Enter the classroom' }).click();
  await page.waitForSelector('.classroom canvas');
  await page.waitForFunction(() => window.__tn);
  await page.getByRole('button', { name: 'Walk in' }).click();
  await wait(1500);
  check(await page.evaluate(() => !document.pointerLockElement), 'cursor stays free after Walk in');
  const gpu = await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); });
  console.log('gpu:', gpu);
  await shot('a-front-of-room');

  const tn = (f, arg) => page.evaluate(f, arg);
  const at = () => tn(() => ({ ...window.__tn.teacher.pos, yaw: window.__tn.teacher.yaw }));
  const p0 = await at();
  await page.mouse.move(900, 300); await page.mouse.down(); await page.mouse.move(700, 300, { steps: 5 }); await page.mouse.up();
  check((await at()).yaw < p0.yaw - 0.2, 'dragging left turns right');
  await page.mouse.wheel(0, -2000); await wait(900);
  check((await tn(() => window.__tn.teacher.fov)) === 34, 'scroll zooms in');
  await shot('f-zoomed-in');
  await page.mouse.wheel(0, 2000); await wait(900);
  await tn(() => { window.__tn.teacher.yaw = Math.PI; });
  await wait(300);
  // Find an on-screen arrow by its pointer cursor, then click it.
  let clicked = false;
  for (let y = 500; y < 700 && !clicked; y += 12) for (let x = 540; x < 760 && !clicked; x += 12) {
    await page.mouse.move(x, y);
    if (await tn(() => document.querySelector('canvas').style.cursor === 'pointer')) { await page.mouse.click(x, y); clicked = true; }
  }
  await wait(1800);
  const p1 = await at();
  check(clicked && Math.hypot(p1.x - p0.x, p1.z - p0.z) > 0.5, 'clicking a ground arrow moves one stop');
  await tn(() => { window.__tn.teacher.yaw = Math.PI; });
  await page.keyboard.press('ArrowUp'); await wait(1200);
  check((await at()).z > p1.z + 0.5, 'arrow key steps forward along the aisle');
  await page.mouse.move(640, 150); 
  const before = await at();
  await page.mouse.click(640, 420); await wait(2500);
  await tn(() => { window.__tn.teacher.stepBack = true; window.__tn.teacher.chosen = null; });
  await wait(600);
  check(Math.hypot((await at()).x - before.x, (await at()).z - before.z) > 0.5, 'clicking a place goes there');
  await page.keyboard.press('m'); await wait(400);
  check(await tn(() => !!document.pointerLockElement), 'M turns on free look');
  await tn(() => { document.exitPointerLock(); window.__tn.walkTo(0, -4.6); });
  await page.waitForFunction(() => window.__tn.teacher.path.length === 0, null, { timeout: 15000 });
  await tn(() => { window.__tn.teacher.yaw = Math.PI; });

  // Hold W straight at a desk: collision must stop us in front of it.
  await page.keyboard.down('w'); await wait(2500); await page.keyboard.up('w');
  const hit = await at();
  check(hit.z > -4.1 && hit.z < -2.6, `W walks and the desk stops us (z -4.6 to ${hit.z.toFixed(2)})`);
  await page.keyboard.down('d'); await wait(700); await page.keyboard.up('d');
  check(Math.abs((await at()).x - hit.x) > 0.3, 'D sidesteps');
  // Strafe until lined up with the aisle, then walk down it.
  await tn(() => window.__tn.walkTo(-0.875, -3.6));
  await page.waitForFunction(() => window.__tn.teacher.path.length === 0, null, { timeout: 15000 });
  await tn(() => { window.__tn.teacher.yaw = Math.PI; window.__tn.teacher.pitch = -0.22; });
  await page.keyboard.down('w'); await wait(1300);
  await shot('b-walking-down-aisle');
  await page.keyboard.up('w');
  await wait(400); await shot('g-ground-arrows');

  const fps = await tn(() => new Promise((res) => { let n = 0; const s = performance.now(); const f = () => { n++; performance.now() - s > 2000 ? res(Math.round((n * 1000) / (performance.now() - s))) : requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  console.log('fps:', fps);

  const lookAt = async (type) => {
    await tn((t) => {
      const { director, seats, walkTo } = window.__tn;
      const seat = director.states.find((x) => x.student.type === t).student.seat;
      const s = seats[seat];
      walkTo(s.x + (s.x >= 0 ? -0.875 : 0.875), s.z - 0.75);
      window.__goal = { s, seat };
    }, type);
    await page.waitForFunction(() => window.__tn.teacher.path.length === 0, null, { timeout: 25000 });
    // Turn to face the student, then really click them in the middle of the screen.
    await tn(() => {
      const { s } = window.__goal;
      const t = window.__tn.teacher;
      const dx = s.x - t.pos.x;
      const dz = s.z + 0.5 - t.pos.z;
      t.yaw = Math.atan2(-dx, -dz);
      t.pitch = -Math.atan2(1.6 - 0.95, Math.hypot(dx, dz));
    });
    await wait(400);
    await page.mouse.click(640, 360);
    await page.waitForFunction(() => window.__tn.teacher.focused !== null, null, { timeout: 8000 });
    await page.waitForFunction(() => window.__tn.teacher.looking !== null, null, { timeout: 4000 });
    check(await tn(() => window.__tn.teacher.looking === window.__goal.seat) && await page.locator('.notebook canvas').isVisible(), `${type}: their notebook opens`);
    check(await page.getByRole('button', { name: 'Back to walking' }).isVisible() && await page.getByRole('button', { name: /^Face / }).isVisible(), `${type}: Face and Back to walking are offered`);
    await wait(1600);
  };
  for (const type of ['lost', 'doodler', 'noRule', 'finished']) {
    await lookAt(type);
    await shot(type === 'lost' ? 'c-look-at-work' : `c-look-at-work-${type}`);
    if (type === 'lost') {
      // The notebook is the student's: dragging on it leaves no mark, and there is nothing to write with.
      const box = await page.locator('.notebook canvas').boundingBox();
      const pixels = () => page.locator('.notebook canvas').evaluate((c) => c.toDataURL());
      const plain = await pixels();
      await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3); await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5, { steps: 10 }); await page.mouse.up();
      await wait(300);
      check((await pixels()) === plain && (await page.locator('.write, .notebook input').count()) === 0 && await page.locator('.read-only').isVisible(), 'the notebook is read-only');
    }
    if (type === 'lost') { await page.keyboard.down('Shift'); await wait(1200); await shot('c-look-at-work-leaning-in'); await page.keyboard.up('Shift'); }
    await page.getByRole('button', { name: /^Face / }).click();
    await page.waitForFunction(() => window.__tn.teacher.looking === null && !window.__tn.teacher.turning);
    check((await page.locator('.say .to input').count()) === 0, `${type}: talking to one student at a time`);
    await wait(1200);
    check(await page.locator('.say').isVisible() && await tn(() => window.__tn.teacher.looking === null), `${type}: after the work, the teacher can talk`);
    await shot(`h-focus-${type}`);
    if (type === 'lost') {
      await page.getByRole('button', { name: 'Speak', exact: true }).click(); await wait(600);
      check((await page.locator('.say textarea').inputValue()) === 'what do you notice about the outside', 'speech is transcribed into the box');
      await page.getByRole('button', { name: 'Stop listening' }).click(); await wait(200);
      await page.locator('.say textarea').fill('what do you notice about the outside wdm');
      const here = await at();
      await page.locator('.say textarea').press('w');
      check((await at()).z === here.z && (await page.locator('.say').count()) === 1, 'typing does not move the teacher');
      await page.locator('.say textarea').press('Enter');
      await wait(300);
      check((await page.locator('.say .chat li.me').last().textContent()).includes('what do you notice about the outside'), 'Enter shows what was said');
      check(new Set(await page.locator('.say .chat li.them b').allTextContents()).size <= 1, 'only one student is in the conversation');
      await page.getByRole('button', { name: 'Open notebook' }).click();
      await page.waitForFunction(() => window.__tn.teacher.looking !== null);
      check(await page.locator('.notebook canvas').isVisible(), 'the notebook opens again from facing the student');
      await page.getByRole('button', { name: /^Face / }).click();
      await page.waitForFunction(() => window.__tn.teacher.looking === null);
    }
    await page.getByRole('button', { name: 'Back to walking' }).click();
    await wait(400);
    check(await tn(() => window.__tn.teacher.focused === null), `${type}: Back to walking leaves the student`);
  }
  check((await page.getByText('look at work').count()) === 0 && (await page.getByText(/sound/i).count()) === 0, 'no E prompt and no sound control');

  await tn(() => window.__tn.walkTo(4.6, -5.6)); // the corner, so every seat is in view
  await page.waitForFunction(() => window.__tn.teacher.path.length === 0, null, { timeout: 25000 });
  await tn(() => { window.__tn.teacher.yaw = Math.PI - 0.72; window.__tn.teacher.pitch = -0.12; });
  await wait(6000); // let proximity reactions wear off
  await page.keyboard.press('Backquote');
  await wait(600);
  check((await page.locator('.debug-label').count()) === 4, 'debug key shows 4 labels');
  const boxes = await page.locator('.debug-label').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight));
  check(boxes.every(Boolean), 'all 4 debug labels are on screen');
  const rects = await page.locator('.debug-label').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  check(!rects.some((r, i) => rects.some((q, j) => j > i && r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom)), 'debug labels do not overlap');
  await shot('d-debug-labels');
  await page.keyboard.press('Backquote');

  // Extra: the board, then every behavior side by side from 4 m.
  await tn(() => { window.__tn.walkTo(0.9, 0); });
  await page.waitForFunction(() => window.__tn.teacher.path.length === 0, null, { timeout: 15000 });
  await tn(() => { window.__tn.teacher.yaw = 0; window.__tn.teacher.pitch = 0.05; });
  await wait(500);
  await shot('e-whiteboard');

  if (process.env.BEHAVIORS) {
    for (const id of ['D1','D2','D3','D4','L1','L2','L3','L4','late','S1','S2','S3','S4','F1','F2','F3','F4']) {
      await tn((b) => {
        const { director, seats, teacher } = window.__tn;
        const type = { D: 'doodler', L: 'lost', S: 'noRule', F: 'finished', l: 'lost' }[b[0]];
        director.update = () => { for (const s of director.states) { s.mask = null; } };
        const st = director.states.find((x) => x.student.type === type);
        st.behavior = b === 'late' ? 'L4' : b; st.late = b === 'late';
        const s = seats[st.student.seat];
        // Camera only: hover 2.2 m in front and to the side so the pose fills the frame.
        teacher.pos = { x: s.x + 0.9, z: s.z - 1.9 }; teacher.yaw = Math.PI - 0.36 + 0.72; teacher.pitch = -0.28;
        teacher.yaw = Math.atan2(0.9, -(2.2)) ;
      }, id);
      await wait(2600);
      const bufs = await page.screenshot({ clip: { x: 440, y: 160, width: 400, height: 400 } });
      writeFileSync(`${process.env.BEHAVIORS}/${id}.png`, bufs);
    }
  }

  await page.getByRole('button', { name: 'End class' }).click({ force: true }).catch(() => undefined);
  await page.keyboard.press('Escape');
  await tn(() => { if (document.pointerLockElement) document.exitPointerLock(); });
  await wait(300);
  if (page.url().includes('/class/')) await page.getByRole('button', { name: 'End class' }).click();
  await page.waitForURL(/reflect/);
  await page.waitForSelector('fieldset.read');
  check(await page.getByRole('button', { name: 'See the debrief' }).isDisabled(), 'the debrief waits for a reflection on every student');
  for (const set of await page.locator('fieldset.read').all()) for (const group of await set.locator('.chips').all()) await group.locator('label').first().click();
  check(await page.getByRole('button', { name: 'See the debrief' }).isDisabled(), 'the debrief waits for a note on the whole class');
  await page.getByLabel('What you noticed about the whole class').fill('The room split between drawers and counters.');
  await shot('k-reflection', 100);
  await page.getByRole('button', { name: 'See the debrief' }).click();
  await page.waitForURL(/debrief/);
  await page.waitForSelector('.debrief:not(.reflection) h1');
  check((await page.getByText('what do you notice about the outside').count()) === 1, 'the debrief shows what was said');
  check((await page.locator('table.students tbody tr').count()) === 4, 'the debrief sets each read beside the real student');
  await shot('l-debrief', 100);
} catch (e) {
  check(false, e.stack);
} finally {
  await browser?.close();
  server.kill();
}
console.log(fail.length ? `\n${fail.length} FAILED` : '\nAll playtest checks passed');
process.exit(fail.length ? 1 : 0);
