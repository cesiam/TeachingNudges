import type { StudentType } from '../../engine/types';
import content from './content.json';

/** What kind of student this is, in the voice the model should take on. */
const TYPES: Record<StudentType, string> = {
  doodler:
    'You are imaginative and easily distracted. You have been doodling in the margins (faces on the triangles, a cat, stars) instead of working. You drew a couple of triangles and stopped there. You perk up if the teacher connects the problem to something you like drawing.',
  lost:
    'You are quiet and unsure of yourself. You counted every side of every triangle and got 300, but something feels off, so you keep erasing and counting again, getting the same thing. You are a bit embarrassed. You tend to ask "Is this right?" and give short, hesitant answers.',
  noRule:
    'You have been working steadily and you see the pattern: you can say it in words ("every time you add a triangle you get one more side"). But you cannot turn that into a rule for any number of triangles, so you do not know how to get to 100 without counting all the way. You are a little frustrated. You like explaining what you see, and you get there if the teacher helps you name the number of triangles or connect your sentence to a rule. Do not write the rule yourself until the teacher helps.',
  finished:
    'You finished early and got it right. You are bored and have started talking to your neighbor, showing them your page. You can explain your rule if asked, and you would enjoy a harder challenge.',
};

/** Where a student's thinking stands, matching what their page shows. */
export function stateFor(type: StudentType, misconceptionId: string | null) {
  return type === 'finished' ? 'finished' : type === 'lost' ? 'every-side' : type === 'noRule' ? 'words'
    : misconceptionId === 'off-by-one' ? 'off-by-one' : misconceptionId === 'recursive' ? 'recursive' : 'barely';
}

/** What is written on the page, matching what scenarios/triangles/worksheets.ts draws. */
function page(type: StudentType, misconceptionId: string | null, method: string | null): string {
  const state = stateFor(type, misconceptionId);
  if (state === 'words') return WORDS_PAGE;
  const m = method ?? 'table';
  const pages: Record<string, Record<string, string>> = {
    drawing: {
      'every-side': 'Three separate triangles, each labeled 3, then "3 + 3 + 3 ..." and "3 × 100 = 300".',
      barely: misconceptionId === 'proportional' ? 'A few triangles and "5 = 7".' : misconceptionId === 'off-by-one' ? 'A few triangles and "103?".' : 'Two triangles, no numbers. Faces drawn on the printed triangles, and a cat and stars in the margin.',
      recursive: 'Rows of triangles drawn out, "7 triangles: 9", and "I can\'t draw 100!".',
      'off-by-one': 'Triangles drawn out, "4 triangles: 5 sides", and "100 triangles: 101".',
      finished: 'A row of triangles with the outside sides numbered, "each new one adds 1 outside side", "4 → 6, 100 → 102", and "rule: n + 2".',
    },
    table: {
      'every-side': 'A table: 1→3, 2→6, 3→9, 100→300, with "×3".',
      barely: misconceptionId === 'proportional' ? 'A table: 5→7, 100→140, with "×20".' : misconceptionId === 'off-by-one' ? 'A table: 1→3, 100→"103?".' : 'A table with one row: 1→3.',
      recursive: 'A table: 1→3, 2→4, 3→5, 4→6, 5→7, 6→8, with "+1 +1 +1 ..." and "...to 100??".',
      'off-by-one': 'A table: 1→3, 2→4, 3→5, 100→101.',
      finished: 'A table: 1→3, 2→4, 3→5, 4→6, 100→102, with "+1 each time" and "rule: n + 2".',
    },
    equation: {
      'every-side': '"P = 3 × n" and "3 × 100 = 300".',
      barely: misconceptionId === 'proportional' ? '"7 ÷ 5 = 1.4" and "1.4 × 100 =" unfinished.' : misconceptionId === 'off-by-one' ? '"100 + 3 = 103?".' : '"3 ×" and nothing more.',
      recursive: '"3 + 1 + 1 + 1 + 1 + 1 ..." and "that\'s a lot of 1s".',
      'off-by-one': '"3 × 100 = 300", "shared: 100 sides", "300 − 200 = 100?", "or 101?".',
      finished: '"3 × 100 = 300", "99 shared sides, each counted twice", "300 − 2 × 99 = 102", "P = 3n − 2(n − 1) = n + 2".',
    },
    story: {
      'every-side': 'A story about an ant: "The ant walks every side of every triangle. 3 × 100 = 300 steps."',
      barely: misconceptionId === 'proportional' ? '"5 triangles was 7 steps, so 100 is 140?"' : misconceptionId === 'off-by-one' ? '"If an ant walks around the outside... 103?"' : 'The start of an ant story, unfinished.',
      recursive: '"The ant walks 3 steps. Add a triangle: 4 steps. Then 5, then 6, then 7 ... the ant gets tired."',
      'off-by-one': '"The ant walks the outside. Top: 50 steps. Bottom: 50. Plus 1 end. 101 steps."',
      finished: '"The ant walks the outside. Top: 50 steps. Bottom: 50. Plus the 2 slanted ends. 50 + 50 + 2 = 102. Any number n: n + 2."',
    },
  };
  return (pages[m] ?? pages.table)[state];
}

/** Carl's page: the pattern in words, and an empty line where the rule should go. */
const WORDS_PAGE = '"1 triangle: 3. 2 triangles: 4. 3 triangles: 5." Then, in a sentence: "It goes up by one every time. Each new triangle adds one more side." Then "Rule: ______" left empty, and "100 → ?".';

const METHOD_WORDS: Record<string, string> = {
  words: 'You think out loud and describe patterns in sentences, not symbols.',
  drawing: 'You think best by drawing pictures.',
  table: 'You like to organize numbers in a table.',
  equation: 'You reach for equations and arithmetic.',
  story: 'You make sense of math by telling a story about it (an ant walking around the triangles).',
};

export function personaNotes(type: StudentType, misconceptionId: string | null, method?: string | null): string {
  const mis = content.misconceptions.find((x) => x.id === misconceptionId);
  return [
    TYPES[type],
    method ? METHOD_WORDS[method] ?? `Your way into the problem is: ${method}.` : '',
    mis ? `Your current thinking has this mistake: ${mis.label.toLowerCase()} (${mis.description}). You believe it is right unless shown otherwise.` : type === 'finished' ? `You have the correct answer: ${content.answers.at100}, and the rule ${content.answers.rule}.` : '',
    `What is on your page right now: ${page(type, misconceptionId, method ?? null)}`,
  ].filter(Boolean).join('\n');
}

/** Who is answering, for the scripted fallback. */
export interface Speaker { type: StudentType; misconceptionId: string | null; method: string | null }

const has = (said: string, re: RegExp) => re.test(said.toLowerCase());
const pick = (list: string[], n: number) => list[n % list.length];

/** Where this student's thinking stands, matching what their page shows. */
function stateOf(s: Speaker) {
  return stateFor(s.type, s.misconceptionId);
}

/** Their answer for 100 triangles, in their own words. */
function answer(s: Speaker): string {
  const m = s.misconceptionId;
  switch (stateOf(s)) {
    case 'finished': return 'It’s 102.';
    case 'every-side': return 'I got 300. Because 3 times 100.';
    case 'off-by-one': return 'I think 101? Or maybe 103, I keep going back and forth.';
    case 'recursive': return 'I don’t have it for 100 yet. I got to 7 triangles and it was 9.';
    case 'words': return 'I don’t have 100 yet. It goes up by one every time… so I’d have to keep counting up to 100?';
    default: return m === 'proportional' ? 'Like 140? 5 triangles is 7, so you times it by 20.' : m === 'off-by-one' ? '103, I think?' : 'I haven’t really done it yet.';
  }
}

/** How they got it, told through their own way of working. */
function explain(s: Speaker): string {
  const st = stateOf(s);
  const how: Record<string, Record<string, string>> = {
    finished: {
      drawing: 'I drew them and only counted the sides on the outside. Every new triangle adds one more outside side, and then there’s the two ends. So it’s n plus 2.',
      table: 'I made a table. 1 is 3, 2 is 4, 3 is 5. It goes up by one each time, so it’s always 2 more than the number. n plus 2.',
      equation: 'There’s 3 times n sides, but the shared ones get counted twice. There’s n minus 1 shared ones, so 3n minus 2 times n minus 1. That simplifies to n plus 2.',
      story: 'I pretended an ant walks around the outside. The top and bottom together are 100 steps, then the two slanted ends. So 102. For any number it’s n plus 2.',
    },
    'every-side': { any: 'Each triangle has 3 sides. So I did 3 plus 3 plus 3, which is 3 times 100. Is that wrong?' },
    'off-by-one': { any: 'I counted the outside for small ones. 4 triangles had 5 sides… so 100 should be 101? But I’m not sure about the ends.' },
    recursive: { any: 'It keeps going up by one. 3, 4, 5, 6… but I can’t keep adding all the way to 100.' },
    words: { any: 'Every time you add a triangle, you get one more side. 1 is 3, 2 is 4, 3 is 5. I just don’t know how to write that as a rule.' },
    barely: { any: s.misconceptionId === 'proportional' ? '5 triangles had 7 sides. 100 is 20 times 5, so 20 times 7 is 140.' : 'I didn’t really get far. I was drawing. *covers the cat*' },
  };
  const row = how[st];
  return row[s.method ?? 'any'] ?? row.any ?? Object.values(row)[0];
}

/** Shapes a teacher might offer as a harder row, with how many sides each has. */
const SHAPES: [RegExp, string, number][] = [
  [/\bsquares?\b/, 'Squares', 4], [/\bpentagons?\b/, 'Pentagons', 5], [/\bhexagons?\b/, 'Hexagons', 6],
  [/\bheptagons?\b/, 'Heptagons', 7], [/\boctagons?\b/, 'Octagons', 8],
];
/** A row of regular s-gons sharing one side has perimeter (s - 2)n + 2: worked out the way a student would say it. */
export function shapeReply(said: string): string | null {
  const hit = SHAPES.find(([re]) => has(said, re));
  if (!hit) return null;
  const [, name, sides] = hit;
  return `${name}? Hmm… each new one adds ${sides - 2} to the outside, plus the 2 ends. So ${sides - 2}n plus 2?`;
}

/** The way in the teacher's words offer, if any. */
function wayIn(said: string): string | null {
  const ways: [RegExp, string][] = [
    [/\b(draw|sketch|picture|diagram|label)/, 'drawing'], [/\b(table|list|column|organi[sz]e)/, 'table'],
    [/\b(graph|plot|axis|points?)\b/, 'graph'], [/\b(equation|variable|formula|letter|n\b)/, 'equation'],
    [/\b(story|imagine|pretend|ant|walk(s|ing)? around|fence)/, 'story'], [/\b(toothpicks?|straws?|blocks?|tiles?|build)/, 'objects'],
    [/\b(explain|describe|in (your own )?words|say it)/, 'words'],
  ];
  return ways.find(([re]) => has(said, re))?.[1] ?? null;
}

/**
 * What a student says when the teacher's nudge moves them forward, used when the model can't answer.
 * It follows what the teacher actually offered: the shape they named, or the way in they suggested.
 */
export function progressReply(situationId: string, said: string, fallback: string): string {
  if (situationId === 'done-early') return shapeReply(said) ?? fallback;
  if (situationId === 'one-rep' || situationId === 'blank' || situationId === 'words-no-rule') {
    const by: Record<string, string> = {
      drawing: 'Okay, I’ll draw it. *sketches three triangles in a row* Only the outside counts… that’s 5.',
      table: 'A table? Okay… 1 is 3, 2 is 4, 3 is 5. Oh, it goes up by one.',
      graph: 'If I plot 1, 2, 3… the dots go up by one each time. It’s a straight line.',
      equation: 'So if n is how many triangles… it’s n and then plus something. Plus 2?',
      story: 'Like an ant walking around the outside? It walks along the top and bottom, then the two ends.',
      objects: 'If I used toothpicks… each new triangle only adds one stick to the outside.',
      words: 'Um… every triangle gives one side to the top or bottom, and then there’s the two ends.',
    };
    const way = wayIn(said);
    if (way && by[way]) return by[way];
  }
  return fallback;
}

/** A short in-character reply to whatever the teacher said, used when the model can't answer. */
export function fallbackReply(s: Speaker, said: string, turn: number): string {
  const st = stateOf(s);
  const t = s.type;
  if (has(said, /harder|challenge|extension|next one|another shape|squares?|pentagons?|hexagons?|heptagons?|octagons?/)) {
    return t === 'finished' ? (shapeReply(said) ?? 'Yes! A harder one? Like squares instead of triangles?') : 'Wait, a harder one? I didn’t finish this one yet.';
  }
  if (has(said, /\b(explain|how did you|how do you|why|walk me through|tell me how|show me|what made you|how come|reason)\b/)) return explain(s);
  if (has(said, /\b(what did you get|what('?s| is) (your|the) (answer|perimeter)|how many|perimeter for 100|for 100|answer)\b/)) return answer(s);
  if (has(said, /\b(shared|inside|outside|middle|counted twice|overlap|double)\b/)) {
    return st === 'every-side' ? 'Oh… so the sides in the middle don’t count? Then it’s less than 300?'
      : st === 'barely' ? 'Wait, the middle sides don’t count? Then my 140 is wrong.'
      : st === 'off-by-one' ? 'Oh, the two ends! So it’s plus 2, not plus 1. 102?'
      : st === 'recursive' || st === 'words' ? 'So each one only adds 1 on the outside… so 100 would be 100 plus something?'
      : 'Yeah, that’s what I did. Only the outside counts.';
  }
  if (has(said, /\b(draw|picture|sketch|table|graph|equation|story|ant|count|try|pattern|smaller|small|start with|what if|look at)\b/)) {
    return pick(t === 'lost' ? ['Okay… so if I draw 2 triangles, that’s… 4 sides on the outside?', 'Like a table? 1 is 3, 2 is… 4? Wait, not 6?']
      : t === 'doodler' ? ['Ooh, I can draw it! *starts sketching triangles in a row*', 'If I draw 4, it’s… 6 around the outside.']
      : t === 'noRule' ? ['I know it goes up by one… but how do I write that for any number?', 'So 1 is 3, 2 is 4, 3 is 5… the answer is always 2 more? Is that a rule?']
      : ['I already did that, it works. Do you have another one?'], turn);
  }
  if (has(said, /\b(great|nice|good job|awesome|well done|love|cool|smart|interesting)\b/)) {
    return t === 'finished' ? 'Thanks! It was kind of easy.' : t === 'lost' ? 'Really? *smiles a little* I thought it was wrong.' : t === 'doodler' ? 'Thanks! Do you like the cat?' : 'Thanks, I guess.';
  }
  if (has(said, /\b(talking|put (that|it) away|focus|stop drawing|pay attention|on task|back to|eyes)\b/)) {
    return t === 'finished' ? 'Sorry, I was just showing them how I did it.' : t === 'doodler' ? 'Sorry. *flips the drawing over*' : 'Okay, sorry.';
  }
  if (has(said, /\b(right|correct|sure|check)\b/) && /\?\s*$/.test(said)) {
    return st === 'finished' ? 'Yeah. I checked it with 3 triangles too.' : 'I think so? I’m not really sure.';
  }
  if (/\?\s*$/.test(said.trim())) return pick([answer(s), t === 'lost' ? 'I don’t know… *looks at the paper*' : 'Hmm. I’m not sure what you mean.'], turn);
  return pick(t === 'finished' ? ['Okay! Can I try a harder one?', 'Cool.'] : t === 'lost' ? ['Okay… I’ll try.', '*quietly* Okay.'] : t === 'doodler' ? ['*nods* Okay.', 'Okay, I can try that.'] : ['Okay… but how do I turn it into a rule?', 'Hmm. Okay.'], turn);
}
