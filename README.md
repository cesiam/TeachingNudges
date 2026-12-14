# Teaching Nudges

Walk a classroom, read the room, and use multiple representations to bring four students into one problem.

## Setup

1. Install Node 20.19 or newer.
2. `npm install`
3. `cp .env.example .env` (optional; no keys are needed).
4. `npm run dev`, then open the address Vite prints (usually http://localhost:5173).

`npm run playtest` plays the app in Chrome (needs Google Chrome installed) and saves pictures to `playtest-screenshots/`. Set `SWIFTSHADER=1` on machines without a GPU.

`npm test` checks the engine, and `npm run build` type-checks and builds the client.

## In the classroom

Drag to look, scroll to zoom, click a ground arrow or any place to move there. Arrow keys step and turn, W A S D walks freely, M switches to mouse look (Esc releases it), Click a student to walk over; their page opens first. Talk after reading it. Hold Shift or right-click to lean in, and click the paper again to reopen it. The backquote key (`) shows each focal student's type and behavior.

On the landing page, `?books=6` adds placeholder books.

To talk to a student, press “Talk to” under their notebook, then press the microphone or type. Students answer from precomputed lines (`scenarios/triangles/answers.json`): the server matches what you said to example teacher moves by meaning, using a small embedding model that runs on the server (`Xenova/all-MiniLM-L6-v2`, downloaded into `models/` by `npm run build`). No API key or outside service is used. When nothing is close, students fall back to keyword-based lines. Voice uses the browser's speech recognition (Chrome, Edge, Safari). In Chrome the audio is sent to Google to be transcribed, and this site keeps only the text.

## How a class plays

- **The four students.** Each name always means the same student (`scenarios/triangles/content.json`, `focalStudents`). Abigail is doodling in the margins. Betty is erasing over and over because she counts every side. Carl can describe the pattern in words but can't turn it into a rule. Dave finished early and starts talking to his neighbor. Their four needs come up within the first minute, so while you help one, the others wait, and Dave's chat with his neighbor follows soon after.
- **Talking brings needs out.** Talking to a student brings out their next need early, so a good nudge counts even before the need would have shown on its own.
- **Needs come up.** Over the 6-minute class, 7 needs appear (`engine/moments.ts`): one per focal student, Dave's neighbor chat, a couple more later, and a whole-class moment near the end. A nudge meets a need if it addresses it without giving the answer. A student stuck in one representation isn't helped by more of the same one.
- **Many ways in.** The status panel shows which representations have moved a student forward, and short coaching notes call out repeats and suggest other ways in.
- **Reward.** Reach at least 3 students through at least 3 different representations without giving the answer and the class is marked *Well taught* (`engine/review.ts`). Extra awards: every student reached, the room never boiled over. Waiting needs make the room restless. If the restlessness bar overflows 3 times, class ends.
- **Reflection.** When class ends, the teacher says how each student they visited saw the problem, then writes what they noticed about the class as a whole. The debrief sets each read beside what was really going on.

`npm run complete` plays one whole class in Chrome, from prep through the reward to the debrief (scripted student replies). `FULL=1 npm run complete` keeps playing until the bell.

**Add scenario** on the landing page saves an idea in this browser. It is a placeholder and not a playable scenario.

## Layout

- `engine/` is the shared classroom. It never imports from `scenarios/`; a test enforces this.
- `engine/scenario.ts` is the `Scenario` interface every scenario implements.
- `engine/config/` holds behaviors, timings, proximity settings and the roster.
- `scenarios/<name>/` holds one scenario, with its content in `content.json`.
- `src/` is the site: landing, briefing, classroom and debrief pages.
- `server/` is the Express server. It matches teacher moves to each scenario's answer bank (`server/answers.ts`).

The class seed is in the URL, so the same link always recreates the same seats and needs.

## How to add a new scenario

Coming in milestone 9, with Seasons as the worked example.
