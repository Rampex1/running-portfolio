// The plan workflow's script (.github/workflows/plan.yml): `plan add` reads the coach's text (PLAN_TEXT) with Claude
// into data/plans/<monday>.json; `plan remove` deletes one week (PLAN_WEEK). --dry-run prints and writes nothing.
import Anthropic from '@anthropic-ai/sdk';
import { todayIn } from '../lib/derive.ts';
import { addPlan, fromClaude, PLAN_SCHEMA, removePlan, stepLabel } from '../lib/plan.ts';
import { ROOT, main } from './paths.ts';

const SYSTEM = `You turn a running coach's weekly training plan, written in French, into structured sessions.

The plan lists weeks ("Semaine du 16 au 22 nov:") and, under each, one line per training day ("- [ ] Mercredi: …").
Return every week and every day that has a line; leave out days the coach did not list. Use today's date (given with
the plan) to pick the year: the dates nearest to today. Each week's start is its Monday. A week can run across two
months ("Semaine du 30 au 6 décembre" starts on 30 November).

For each day:
- weekday_fr: the French day name as written (Lundi … Dimanche).
- kind, from the session's main set: easy (a jog, easy or long run), threshold (a tempo run, or reps of 1 km or more
  or 4 min or more at about 10 km to half-marathon pace, slower than about 3:20/km, including pace work inside a run:
  "6x1km (3:45–> 3:25)", "12km, inclure 5x2min en 3.45/km"), interval (shorter or faster reps: track repeats of
  200–800 m, 1–3 min, or anything at 3:20/km or faster: "8x400m en 70", "2(1000m en 2:55 …)"), race (a race, time
  trial "TT" or competition), rest (rest day).
- title_en: a short English summary, at most 60 characters, e.g. "10 km easy", "2 × 600 m, 8 × 400 m, 3 × 200 m",
  "6 × 1 km, 3:45 → 3:25/km", "1500 m time trial".
- est_km: the day's total distance in km when it can be worked out (warm-up + reps + cool-down; leave out recovery
  jogs), else 0.
- original: the coach's text for the day, exactly as written, without the checkbox and day name.
- steps: the session in order. Leave out people's names.

The coach's notation:
- "WU" is a warm-up and "CD" a cool-down; "2CD" means a 2 km cool-down.
- "2x600m en 1:48 (3:00/km)": reps step, count 2, distance_m 600, target_s 108, pace_s_km 180.
- "r:" is the recovery between reps. A bare number up to 10 is minutes ("r:4" = 240 s, "r:1" = 60 s), a bigger one is
  seconds ("r:45" = 45 s), and m:ss is minutes and seconds ("r:1:15" = 75 s). "r:2:30-5" means 2:30 between reps and
  5 minutes after the set: rest_s 150, rest_after_s 300.
- "6x1km (3:45–> 3:25)": a progression, pace_s_km 225 and pace_to_s_km 205. "6x400m (72 à 68)": target_s 72,
  target_to_s 68.
- "2(1000m en 2:55 r:4 + 300m en 51 r:1:30 + 200m en 33) r:6": a set step, count 2, rest_after_s 360, whose steps are
  three reps steps (count 1 each): 1000 m target_s 175 rest_s 240; 300 m target_s 51 rest_s 90; 200 m target_s 33.
- "5x1min en 3:10/km": reps, count 5, duration_s 60, pace_s_km 190.
- "ou" gives an alternative: "5x200m ou 30 sec en 2:55/km" is reps of 200 m with note "or 30 s".
- "12km, inclure 5x2min en 3.45/km": a run step of 12000 m with note "includes the reps below", then a reps step of
  5 × 120 s at pace_s_km 225 with note "within the 12 km"; est_km 12.
- "10 km jog": a run step of 10000 m. "1500m TT": a reps step, count 1, distance_m 1500, note "time trial".

Every number is in seconds or metres. Use 0 for a number the coach did not give, and "" for no note. Notes are short
and in English. Only a set step has steps; every other step has steps [].`;

async function claudeParse(text: string, today: string): Promise<unknown> {
  const client = new Anthropic(); // ANTHROPIC_API_KEY, a repository secret in the workflow
  const res = await client.beta.messages.create({
    model: 'claude-opus-5-5',
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: PLAN_SCHEMA } },
    system: SYSTEM,
    messages: [{ role: 'user', content: `Today is ${today}.\n\n<plan>\n${text}\n</plan>` }],
  });
  if (res.stop_reason === 'refusal') throw new Error('Claude declined to read this plan');
  if (res.stop_reason === 'max_tokens') throw new Error('the answer was cut off; try fewer weeks at once');
  const out = res.content.find((b) => b.type === 'text');
  if (!out || out.type !== 'text') throw new Error('Claude returned no plan');
  return fromClaude(JSON.parse(out.text));
}

const dryRun = process.argv.includes('--dry-run');
await main(async () => {
  const cmd = process.argv[2];
  if (cmd === 'add') {
    const weeks = await addPlan(ROOT, process.env.PLAN_TEXT ?? '', todayIn(process.env.TZ_HOME || 'America/Toronto'), claudeParse, dryRun);
    for (const w of weeks) {
      console.log(`Week of ${w.start}${dryRun ? ' (dry run, not saved)' : ''}`);
      for (const d of w.days) console.log(`  ${d.date} ${d.kind}: ${d.title_en}\n${d.steps.map((s) => `    - ${stepLabel(s)}`).join('\n')}`);
    }
  } else if (cmd === 'remove') {
    removePlan(ROOT, (process.env.PLAN_WEEK ?? '').trim(), dryRun);
    console.log(`Removed the week of ${process.env.PLAN_WEEK}${dryRun ? ' (dry run)' : ''}`);
  } else throw new Error('usage: plan <add|remove> [--dry-run]');
});
