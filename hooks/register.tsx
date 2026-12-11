// clawd-life: the Claude creature, alive in the terminal.
// From the earlier private clawd-life: the welcome scene, spinner words, an icon per tool row, a toast after long turns.
// New: ONE creature in the band above the prompt (./band.tsx) that moves the way clawd's Clawd does
// (Probst1nator/clawd, MIT) and acts out what Claude is doing the way crab-buddy's crab does (pvjbuilds/crab-buddy,
// MIT). The band costs no tokens. Model calls happen only on /clawd act|emote|skin create|change (typed by the
// person) and while /clawd autopick is on (Haiku, off by default).
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'
import type { ActStep, BandState, Cue, EmoteArt, MiniInfo, Mood, Routine, SkinArt } from '../types'
import {
  BRIEF, BUILTIN, MAKE_SYSTEM, PICK_SYSTEM, RESERVED, actPrompt, classify, describeSteps, emoteFrom, emotePrompt,
  parseJson, pickPrompt, routineFrom, quadrants, skinFrom, skinPrompt,
} from './looks'
// type-only: makes `claude plugin validate` type-check the surface modules too (erased at run time)
import { festsOn, FEST_IDS, FESTS } from './fest'
import type Band from './band'
import type Critter from './critter'
export type Surfaces = [typeof Band, typeof Critter]

const ORANGE = '#D97757'

const WORDS: Record<string, string[]> = {
  thinking: ['Pondering', 'Mulling it over', 'Scheming', 'Daydreaming'],
  responding: ['Scribbling', 'Typing furiously', 'Wording it'],
  'tool-use': ['Tinkering', 'Clawing at it', 'Rummaging'],
  'tool-input': ['Plotting a move', 'Lining it up'],
  requesting: ['Waking up', 'Stretching'],
}

const ICONS: Record<string, [string, string]> = {
  Bash: ['❯', 'green'], PowerShell: ['❯', 'green'], Read: ['◉', 'cyan'], Edit: ['✎', 'yellow'],
  Write: ['✚', 'yellow'], NotebookEdit: ['✎', 'yellow'], Grep: ['⌕', 'magenta'], Glob: ['⌕', 'magenta'],
  Agent: ['✦', ORANGE], Task: ['✦', ORANGE], WebFetch: ['◍', 'blue'], WebSearch: ['◍', 'blue'], Skill: ['✧', ORANGE],
}

// --- the band's state ------------------------------------------------------------------------------------------------
const START: BandState = { mood: 'idle', moodN: 0, isBusy: false, cues: '[]', minis: '[]', skin: '', season: '' }
const band = atom({ plugin: 'clawd-life', key: 'band' } as const, START)
const isOn = atom({ plugin: 'clawd-life', key: 'isOn' } as const, true)

const MINI_COLORS = ['#6FB3D2', '#8FC96F', '#C89BE0', '#E0C060'] // clawd MINI_COLORS, first four
const MAX_MINIS = 4
const SEASONS = ['friday', 'weekend', 'sundayNight', ...FEST_IDS]
const SHOWS = ['beach', 'moonwalk', 'duel', 'chai', 'cricket', 'fest', 'doze']
const PICK_MIN_MS = 10_000, PICK_MAX_MS = 60_000 // clawd PICK_MIN_S / PICK_MAX_S
const PICK_QUIET_MS = 5 * 60_000 // timer picks stop this long after the last session event (this mod's choice)
const FEED_MAX = 40
const MAKE_MODEL = 'opus' // clawd MAKE_MODEL; manual /clawd ... create|change only
const PICK_MODEL = 'haiku' // the only autopick model (user decision 2026-12-11)
const NAME = /^[a-z][a-z0-9_]{1,30}$/

const parse = <T,>(s: string, fallback: T): T => { try { return s ? (JSON.parse(s) as T) : fallback } catch { return fallback } }
const isSub = (e: unknown) => typeof (e as { agentId?: unknown }).agentId === 'string'
const oneLine = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t }

// Module variables start over on a reload; what the drawing needs is in $.state.
const mod = {
  fails: 0,
  testFailed: false,
  autopick: false,
  pickGen: 0,
  picking: false,
  feed: [] as string[],
  recent: [] as string[],
  lastEventAt: 0,
  making: new Set<string>(),
}

type $T = EngineInterface

async function setBand($: $T, fn: (b: BandState) => BandState): Promise<void> {
  await update($, band, b => fn(b ?? START))
}
async function setMood($: $T, mood: Mood): Promise<void> {
  await setBand($, b => ({ ...b, mood, moodN: b.moodN + 1, isResting: false }))
}
async function cue($: $T, c: Omit<Cue, 'n'>): Promise<void> {
  await setBand($, b => {
    const list = parse<Cue[]>(b.cues, [])
    const n = list.reduce((m, x) => Math.max(m, x.n), 0) + 1
    return { ...b, cues: JSON.stringify([...list, { ...c, n }].slice(-4)) }
  })
}
async function setMinis($: $T, fn: (m: MiniInfo[]) => MiniInfo[]): Promise<void> {
  await setBand($, b => ({ ...b, minis: JSON.stringify(fn(parse<MiniInfo[]>(b.minis, []))) }))
}
function feed(line: string, now: number): void {
  mod.lastEventAt = now
  if (!mod.autopick) return
  mod.feed.push(line)
  if (mod.feed.length > FEED_MAX) mod.feed.splice(0, mod.feed.length - FEED_MAX)
}

// --- made acts, emotes and skins, kept in the plugin's own $.store (no files, no processes) --------------------------
type Kind = 'act' | 'emote' | 'skin'
async function loadAll<T>($: $T, kind: Kind): Promise<T[]> {
  const keys = (await $.store.keys()).filter(k => k.startsWith(`${kind}:`)).sort()
  const out: T[] = []
  for (const k of keys) { const v = await $.store.get(k); if (v && typeof v === 'object') out.push(v as T) }
  return out
}
async function loadOne<T>($: $T, kind: Kind, name: string): Promise<T | undefined> {
  const v = await $.store.get(`${kind}:${name}`)
  return v && typeof v === 'object' ? (v as T) : undefined
}

/** A made act's steps with its emotes and played acts filled in (clawd linkRoutine, one level). */
async function linked($: $T, r: Routine, depth = 0): Promise<ActStep[]> {
  const out: ActStep[] = []
  for (const s of r.steps) {
    if (s.do === 'emote' && s.name) { const worn = await loadOne<EmoteArt>($, 'emote', s.name); if (worn) out.push({ ...s, worn }) }
    else if (s.do === 'play' && s.name) { const inner = depth < 1 ? await loadOne<Routine>($, 'act', s.name) : undefined; if (inner) out.push({ ...s, inner: await linked($, inner, depth + 1) }) }
    else out.push(s)
  }
  return out
}

/** Plays a built-in act, a made act or an emote by name; what happened, as a line. */
async function play($: $T, name: string, times: number): Promise<string> {
  if (BUILTIN[name]) { await cue($, { kind: 'play', steps: [{ do: name }], times }); return `▶ ${name}${times > 1 ? ` x${times}` : ''}` }
  const act = NAME.test(name) ? await loadOne<Routine>($, 'act', name) : undefined
  if (act) { await cue($, { kind: 'play', steps: await linked($, act), times }); return `▶ ${name}: ${act.title}` }
  const emote = NAME.test(name) ? await loadOne<EmoteArt>($, 'emote', name) : undefined
  if (emote) { await cue($, { kind: 'emote', emote }); return `▶ emote ${name}: ${emote.title}` }
  return `No act or emote named ${name}. /clawd list shows them; /clawd help shows the commands.`
}

// --- manual makers (clawd makeAct / emotes / skins as one Opus call each: no subagent, no claude -p, no files) ------
const snake = (words: string[]) => words.join('_').toLowerCase().replace(/[^a-z0-9_]/g, '').replace(/^[^a-z]+/, '').slice(0, 31)

function preview(kind: Kind, v: Routine & EmoteArt & SkinArt): string {
  if (kind === 'act') return describeSteps(v)
  if (kind === 'skin') return quadrants(v.normal).join('\n')
  return [...(v.tool ? ['tool:', ...quadrants(v.tool.rows)] : []), ...(v.prop ? ['prop:', ...quadrants(v.prop.rows)] : [])].join('\n')
}

function startMake($: $T, kind: Kind, name: string, what: string, old?: Routine & EmoteArt & SkinArt): string {
  const id = `${kind}:${name}`
  if (mod.making.has(id)) return `Already making ${kind} ${name}.`
  mod.making.add(id)
  // On a timer, so the command answers at once and the call outlives its dispatch.
  $.clock.after(0, async () => {
    try {
      const made = await loadAll<Routine>($, 'act'), emotes = await loadAll<EmoteArt>($, 'emote')
      const prompt = kind === 'act'
        ? actPrompt(name, what, emotes.map(e => e.name), made.filter(r => r.name !== name).map(r => r.name), old)
        : kind === 'emote' ? emotePrompt(name, what, old) : skinPrompt(name, what, old)
      const r = await $.model.complete({ model: MAKE_MODEL, system: MAKE_SYSTEM, prompt, maxTokens: 3000, timeoutMs: 180_000 })
      if (!r.isAnswered) { $.ui.log(`clawd: making ${kind} ${name} failed (${r.reason})`); return }
      const j = parseJson(r.text)
      if (!j) { $.ui.log(`clawd: ${kind} ${name}: the reply was no JSON object`); return }
      const title = typeof j.title === 'string' && j.title.trim() ? j.title : what || name.replace(/_/g, ' ')
      const raw = { ...j, name, title }
      const v = kind === 'act' ? routineFrom(raw) : kind === 'emote' ? emoteFrom(raw) : skinFrom(raw)
      if (typeof v === 'string') { $.ui.log(`clawd: ${kind} ${name} was refused: ${v}`); return }
      await $.store.set(id, { ...v, made: new Date(await $.clock.now()).toISOString() })
      $.ui.log(`clawd: ${old ? 'changed' : 'made'} ${kind} ${name}: ${v.title}\n${preview(kind, v as Routine & EmoteArt & SkinArt)}`)
      if (kind !== 'skin') await play($, name, 1)
      else if (parse<SkinArt | null>((await read($, band)).skin, null)?.name === name) await setBand($, b => ({ ...b, skin: JSON.stringify(v) }))
    } catch (err) {
      $.ui.log(`clawd: making ${kind} ${name} failed: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      mod.making.delete(id)
    }
  })
  return `Making ${kind} ${name} with ${MAKE_MODEL} in the background (one model call on your usage). The result shows here.`
}

// --- autopick: Haiku only, picks among existing acts and emotes, never makes new ones, off by default ------------------
async function pickNext($: $T, trigger: string): Promise<void> {
  if (!mod.autopick || mod.picking || !(await read($, isOn))) return
  mod.picking = true
  try {
    const made = await loadAll<Routine>($, 'act'), emotes = await loadAll<EmoteArt>($, 'emote')
    const acts = [
      ...Object.entries(BUILTIN).map(([n, w]) => `${n}: ${w}`),
      ...made.map(r => `${r.name}: ${r.title}`),
      ...emotes.map(e => `${e.name}: holds ${e.title} for ${e.dur} s`),
    ]
    const d = new Date(await $.clock.now()) // replaces clawd's `date` process
    const time = `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    const lines = mod.feed.splice(0)
    const prompt = pickPrompt([`trigger: ${trigger}`, ...lines], acts, (await read($, band)).mood, time, mod.recent)
    const r = await $.model.complete({ model: PICK_MODEL, system: PICK_SYSTEM, prompt, maxTokens: 200, timeoutMs: 30_000 })
    if (!r.isAnswered) return
    const j = parseJson(r.text)
    const name = typeof j?.play === 'string' ? j.play : ''
    if (!name || !acts.some(a => a.startsWith(`${name}:`))) return
    const times = typeof j?.times === 'number' ? Math.min(3, Math.max(1, Math.round(j.times))) : 1
    mod.recent = [name, ...mod.recent].slice(0, 5)
    await play($, name, times)
  } finally {
    mod.picking = false
  }
}
function schedulePicks($: $T): void {
  const gen = ++mod.pickGen
  const loop = (): void => {
    $.clock.after(PICK_MIN_MS + Math.random() * (PICK_MAX_MS - PICK_MIN_MS), async () => {
      if (gen !== mod.pickGen || !mod.autopick) return
      if ((await $.clock.now()) - mod.lastEventAt < PICK_QUIET_MS) await pickNext($, 'timer')
      loop()
    })
  }
  loop()
}
async function setAutopick($: $T, on: boolean): Promise<void> {
  mod.autopick = on
  mod.pickGen++
  await $.store.set('autopick', on)
  if (on) schedulePicks($)
}

// --- /clawd ------------------------------------------------------------------------------------------------------------
const HELP = [
  '/clawd                       what the creature is doing',
  `/clawd <act> [n]             play an act (or an emote), up to 5 times: ${Object.keys(BUILTIN).join(', ')}`,
  '/clawd sing                  sing famous equations for 20 seconds',
  '/clawd demo                  play every act, then your made acts and emotes, one after another',
  '/clawd list [acts|made|emotes|skins]',
  '/clawd act create <name> [what]   Opus writes a new act (one model call on your usage)',
  '/clawd act change <name> <what> | delete <name> | preview <name>',
  '/clawd emote <name>          hold an emote for a while',
  '/clawd emote create|change|delete|preview <name> [what]   (create/change: one Opus call)',
  '/clawd skin <name>|none      wear a skin for this session',
  '/clawd skin create|change|delete|preview <name> [what]    (create/change: one Opus call)',
  '/clawd show <beach|moonwalk|duel|chai|cricket|fest|doze>   play an idle scene now (fest: today\'s festival; doze: the bed)',
  '/clawd season <festival|friday|weekend|sundayNight|auto>   try a calendar look (a festival also plays its act); /clawd season list',
  '/clawd autopick [on|off|now] Haiku picks the acts while the session is active; off by default (each pick is a small model call on your usage)',
  '/clawd on | off              show or hide the creature',
  'Press the creature to pet it (needs a terminal that reports the mouse).',
].join('\n')

async function clawd($: $T, args: string): Promise<string> {
  const words = args.trim().split(/\s+/).filter(Boolean)
  const [w0raw = '', w1 = '', w2 = '', ...rest] = words
  const w0 = w0raw === 'seasons' ? 'season' : w0raw === 'shows' ? 'show' : w0raw
  const b = await read($, band)
  if (!w0) {
    const skin = parse<SkinArt | null>(b.skin, null)
    return `The creature shows: ${b.mood}${b.isBusy ? ' (working)' : ''} · ${(await read($, isOn)) ? 'on' : 'off'} · skin: ${skin?.name ?? 'its own'} · autopick: ${mod.autopick ? `on (${PICK_MODEL})` : 'off'} · /clawd help`
  }
  if (w0 === 'help') return HELP
  if (w0 === 'sing') {
    await cue($, { kind: 'sing' })
    return '♪ Singing for 20 seconds.'
  }
  if (w0 === 'demo') {
    const made = await loadAll<Routine>($, 'act'), emotes = await loadAll<EmoteArt>($, 'emote')
    const names = [...Object.keys(BUILTIN), ...made.map(r => r.name), ...emotes.map(e => e.name)]
    const steps = await linked($, { steps: [
      ...Object.keys(BUILTIN).map(n => ({ do: n })),
      ...made.map(r => ({ do: 'play', name: r.name })),
      ...emotes.map(e => ({ do: 'emote', name: e.name })),
    ] } as unknown as Routine)
    await cue($, { kind: 'play', steps, times: 1 })
    return `▶ demo, in this order: ${names.join(', ')}`
  }
  if (w0 === 'on' || w0 === 'off') {
    await update($, isOn, () => w0 === 'on')
    await $.store.set('isOn', w0 === 'on')
    return w0 === 'on' ? 'The creature is back.' : 'The creature is hidden (remembered). /clawd on brings it back.'
  }
  if (w0 === 'list') {
    const made = await loadAll<Routine>($, 'act'), emotes = await loadAll<EmoteArt>($, 'emote'), skins = await loadAll<SkinArt>($, 'skin')
    const parts: string[] = []
    if (!w1 || w1 === 'acts') parts.push(`Acts: ${Object.keys(BUILTIN).join(', ')}`)
    if (!w1) parts.push(`Scenes (/clawd <scene>): ${SHOWS.join(', ')}`, `Festivals (/clawd <festival>; today: ${festsOn(Date.now()).map(f => f.id).join(', ') || 'none'}): ${FEST_IDS.join(', ')}`)
    if (!w1 || w1 === 'acts' || w1 === 'made') parts.push(`Made acts: ${made.map(r => `${r.name} (${r.title})`).join(', ') || 'none'}`)
    if (!w1 || w1 === 'emotes') parts.push(`Emotes: ${emotes.map(e => `${e.name} (${e.title})`).join(', ') || 'none'}`)
    if (!w1 || w1 === 'skins') parts.push(`Skins: ${skins.map(s => `${s.name} (${s.title})`).join(', ') || 'none'}`)
    return parts.join('\n')
  }
  if (w0 === 'autopick') {
    if (w1 === 'sonnet' || w1 === 'opus') return 'This build picks with Haiku only.'
    if (w1 === 'now') {
      if (!mod.autopick) return 'Autopick is off. /clawd autopick turns it on.'
      $.clock.after(0, () => void pickNext($, 'asked with /clawd autopick now'))
      return 'Picking once with Haiku.'
    }
    const on = w1 === 'on' || w1 === 'haiku' ? true : w1 === 'off' ? false : !mod.autopick
    await setAutopick($, on)
    return on
      ? `Autopick on: ${PICK_MODEL} picks acts after prompts and turns and every 10-60 s while the session is active (it stops 5 min after the last event). It never makes new acts. Each pick is one small model call on your usage. /clawd autopick turns it off.`
      : 'Autopick off: the creature picks its own acts at random, with no model calls.'
  }
  if (FESTS[w0] && !w1) return clawd($, `season ${w0}`) // /clawd onam = /clawd season onam
  if (SHOWS.includes(w0) && !w1) return clawd($, `show ${w0}`) // /clawd beach = /clawd show beach
  if (w0 === 'show') {
    if (!SHOWS.includes(w1)) return `Scenes: ${SHOWS.join(', ')}.`
    await cue($, { kind: 'show', name: w1 })
    return `▶ ${w1}`
  }
  if (w0 === 'season') {
    if (w1 === 'list' || (w1 !== 'auto' && !SEASONS.includes(w1))) {
      const today = festsOn(Date.now()).map(f => f.name).join(', ') || 'none'
      return `Today: ${today}.\nFestivals: ${FEST_IDS.join(', ')}.\nAlso: friday, weekend, sundayNight, or auto.`
    }
    await setBand($, x => ({ ...x, season: w1 === 'auto' ? '' : w1 }))
    if (FESTS[w1]) { await cue($, { kind: 'show', name: 'fest' }); return `Calendar look: ${FESTS[w1]?.name} (this session), and its act now. /clawd season auto goes back to the date.` }
    return w1 === 'auto' ? 'The calendar look follows the date again.' : `Calendar look: ${w1} (this session).`
  }
  if (w0 === 'act' || w0 === 'emote' || w0 === 'skin') {
    const kind: Kind = w0
    if (!['create', 'change', 'delete', 'preview'].includes(w1)) {
      if (kind === 'act') return 'Use /clawd act create|change|delete|preview <name>.'
      if (kind === 'emote') return w1 ? play($, w1, 1) : 'Use /clawd emote <name>, or create|change|delete|preview.'
      if (w1 === 'none' || w1 === 'auto') { await setBand($, x => ({ ...x, skin: '' })); return 'The creature wears its own body.' }
      const skin = NAME.test(w1) ? await loadOne<SkinArt>($, 'skin', w1) : undefined
      if (!skin) return `No skin named ${w1 || '(none given)'}. /clawd list skins shows them.`
      await setBand($, x => ({ ...x, skin: JSON.stringify(skin) }))
      return `The creature wears ${skin.name} for this session. /clawd skin none takes it off.`
    }
    // create takes a snake_case name, or turns the first words of a sentence into one (clawd asks Haiku for it)
    const isNamed = NAME.test(w2)
    const name = w1 === 'create' && !isNamed ? snake([w2, ...rest].slice(0, 4)) : w2
    if (!NAME.test(name)) return `Give a snake_case name: /clawd ${kind} ${w1} <name> [what].`
    if (BUILTIN[name] || RESERVED.includes(name)) return `${name} is a built-in name.`
    const what = (w1 === 'create' && !isNamed ? [w2, ...rest] : rest).join(' ')
    const old = await loadOne<Routine & EmoteArt & SkinArt>($, kind, name)
    if (w1 === 'delete') {
      if (!old) return `No ${kind} named ${name}.`
      await $.store.delete(`${kind}:${name}`)
      return `Deleted ${kind} ${name}.`
    }
    if (w1 === 'preview') {
      if (!old) return `No ${kind} named ${name}.`
      if (kind !== 'skin') await play($, name, 1)
      return `${kind} ${name}: ${old.title}\n${preview(kind, old)}`
    }
    if (w1 === 'change' && !old) return `No ${kind} named ${name}; create it first.`
    if (w1 === 'create' && old) return `${kind} ${name} exists; use change, or delete it first.`
    return startMake($, kind, name, what, w1 === 'change' ? old : undefined)
  }
  const times = Math.min(5, Math.max(1, Number.parseInt(w1, 10) || 1))
  return play($, w0, times)
}

// --- hooks ---------------------------------------------------------------------------------------------------------------
/** The window is solid, so a message's grey bar or text stops at its edge instead of running behind Clawd (user
 *  2026-12-11). Windows Terminal's default background (Campbell scheme); change it with the terminal's theme. */
const TERMINAL_BG = '#0C0C0C'

/** Widest the floating box Clawd walks in may be, at the right edge. The engine allows less (40 on screen). */
const FLOAT_COLUMNS = 70
/** Rows from the foot of the screen to the box: the prompt's two rules, its line and the footer. Pinned there rather
 *  than `anchor="above"`, which moved it up and down with whatever was stacked on the prompt (2026-12-11). */
const PROMPT_ROWS = 4

export const register: Register = on => {
  let startedAt = 0
  let tools = 0
  // crab-buddy: a compaction squashes the creature only once the settings PreCompact hooks let it run
  let armed: string | undefined
  let squished = false

  on('session.start', async ($, e, next) => {
    const started = await next(e)
    await $.command.register({ name: 'clawd', description: 'The creature above the prompt: acts, emotes, skins, season, autopick, on/off', argumentHint: '[help|demo|list|act|emote|skin|season|autopick|on|off]' })
    if ((await $.store.get('isOn')) === false) await update($, isOn, () => false)
    mod.autopick = (await $.store.get('autopick')) === true // off unless the person turned it on: it spends their usage
    mod.lastEventAt = await $.clock.now()
    if (mod.autopick) schedulePicks($)
    return started
  })

  on('ui.render', { component: 'Welcome' }, ($, e, next) => {
    if (!e.props.isLive || e.surface !== 'terminal') return next(e)
    const { Box, Text, Client } = $.ui.resolve(e)
    return (
      <Box flexDirection="row">
        <Client key="welcome" module="./critter.tsx" props={{ mode: 'welcome' }} width={11} height={5} />
        <Box flexDirection="column" marginLeft={2} marginTop={1}>
          <Text bold color={ORANGE}>Claude Code v{e.props.version}</Text>
          <Text dimColor>{e.props.model}{e.props.plan ? ` · ${e.props.plan}` : ''}</Text>
          <Text dimColor>{e.props.cwd}</Text>
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    // the creature is drawn on the terminal only, in at most 4 rows
    if (e.props.hasSurvey || e.surface !== 'terminal' || e.props.maxRows < 3 || !(await read($, isOn))) return next(e)
    // in the fullscreen layout it floats instead (BesidePrompt below), so no rows are reserved for it
    if (e.viewport?.isFullscreen) return next(e)
    const b = await read($, band)
    const { Client } = $.ui.resolve(e)
    return <Client key="band" module="./band.tsx" props={b} width="100%" height={Math.min(4, e.props.maxRows)} />
  })

  // Fullscreen: a cell of no width, and from it a box floating above the prompt over the right of the transcript,
  // which therefore runs all the way down (2026-12-11).
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.floatRows < 4 || !(await read($, isOn))) return next(e)
    const b = await read($, band)
    const { Box, Client } = $.ui.resolve(e)
    // never wider than the engine lets a box float (40 on screen, 2026-12-11): what is past it is cut off, and the
    // creature walked out of sight there
    const width = Math.min(FLOAT_COLUMNS, e.props.floatColumns)
    return (
      <Box width={0}>
        <Box position="absolute" bottom={PROMPT_ROWS} right={0} width={width} height={4} backgroundColor={TERMINAL_BG}>
          <Client key="float" module="./band.tsx" props={{ ...b, isFloating: true }} width={width} height={4} />
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    const list = WORDS[e.props.mode] ?? ['Pondering']
    const word = e.props.message ?? list[e.props.word.length % list.length] ?? e.props.word
    // mini creature removed 2026-12-10 (user: squashed and drawn on its own line); words only
    return next({ ...e, props: { ...e.props, word } })
  })

  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const row = await next(e)
    const [icon, color] = e.props.isErrored ? ['✗', 'red'] : (ICONS[e.props.tool] ?? (e.props.tool.startsWith('mcp__') ? ['⬡', 'blue'] : ['•', 'gray']))
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="row">
        <Text color={color}>{icon} </Text>
        <Box flexDirection="column" flexGrow={1}>{row}</Box>
      </Box>
    )
  })

  on('prompt.submit', async ($, e, next) => {
    startedAt = await $.clock.now()
    tools = 0
    if (e.origin.kind !== 'plugin' && !e.text.trimStart().startsWith('/')) {
      feed(`user: ${oneLine(e.text, 200)}`, startedAt)
      await cue($, { kind: 'prompt' }) // clawd: it hops when you send a prompt
      if (mod.autopick) $.clock.after(1, () => void pickNext($, 'prompt sent'))
    }
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (!isSub(e)) {
      await setBand($, b => ({ ...b, mood: 'think', moodN: b.moodN + 1, isBusy: true, isResting: false }))
    }
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    tools += 1
    if (isSub(e)) return next(e)
    const tool = String(e.tool)
    const m = classify(tool, e as never as Record<string, unknown>)
    await setMood($, m)
    const r = await next(e)
    const isError = r.isError === true
    feed(`tool ${tool}${isError ? ' (failed)' : ''}`, await $.clock.now())
    // crab-buddy step(): what the result means
    if (m === 'test') {
      if (isError) { mod.testFailed = true; await setMood($, 'testf'); await cue($, { kind: 'error' }) }
      else { await setMood($, mod.testFailed ? 'fixed' : 'testp'); await cue($, { kind: mod.testFailed ? 'fixed' : 'testPass' }); mod.testFailed = false }
      mod.fails = isError ? mod.fails + 1 : 0
    } else if (isError) {
      mod.fails += 1
      await setMood($, mod.fails >= 3 ? 'dizzy' : 'debug')
      await cue($, { kind: 'error' })
    } else {
      mod.fails = 0
      if (BRIEF.has(m)) await setMood($, 'think')
      // the mood itself is kept, so a quick tool's scene is still seen (2026-12-11: thinking showed only at a turn's start)
      else await setBand($, b => ({ ...b, isResting: true }))
    }
    return r
  })

  // A permission dialog opened: a question mark until the call goes on (crab-buddy).
  on('classic.PermissionRequest', async ($, e, next) => {
    if (!isSub(e)) await setMood($, 'ask')
    return next(e)
  })

  // A subagent started: a mini creature for it while it runs (clawd spawnMini).
  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    const id = started.agentId
    if (typeof id === 'string') {
      await setMinis($, ms => {
        const live = ms.filter(m => !m.isLeaving)
        if (live.length >= MAX_MINIS) return ms
        const color = MINI_COLORS.find(c => !live.some(m => m.color === c)) ?? MINI_COLORS[0] ?? '#6FB3D2'
        return [...ms, { id, color, isLeaving: false }]
      })
    }
    return started
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    const now = await $.clock.now()
    if (isSub(e)) {
      // its mini runs off; the entry goes a while later (clawd endMini / leave)
      const id = String((e as { agentId?: unknown }).agentId)
      await setMinis($, ms => ms.map(m => (m.id === id ? { ...m, isLeaving: true } : m)))
      $.clock.after(15_000, () => void setMinis($, ms => ms.filter(m => m.id !== id)))
      return result
    }
    await setBand($, b => ({ ...b, mood: 'done', moodN: b.moodN + 1, isBusy: false }))
    await cue($, { kind: 'turnEnd' })
    feed(`turn ended (${e.reason})`, now)
    if (mod.autopick) $.clock.after(1, () => void pickNext($, 'turn ended'))
    const seconds = Math.round((now - startedAt) / 1000)
    if (startedAt > 0 && seconds >= 45) $.ui.toast(`✻ Done after ${seconds}s and ${tools} tool calls`)
    return result
  })

  on('session.compact', async ($, e, next) => {
    if (e.trigger === 'precompute' || isSub(e)) return next(e)
    armed = e.trigger
    try {
      return await next(e)
    } finally {
      armed = undefined
      if (squished) {
        squished = false
        await setBand($, b => ({ ...b, mood: b.isBusy ? 'think' : 'idle', moodN: b.moodN + 1 }))
      }
    }
  })
  on('classic.PreCompact', async ($, e, next) => {
    const r = await next(e)
    if (armed && !r.block && !r.preventContinuation) {
      squished = true
      await setMood($, 'comp')
    }
    return r
  })

  on('command.run', { command: 'clawd' }, async ($, e) => ({ text: await clawd($, e.args) }))
}
