// Pure helpers for the hooks module: what a tool call means (crab-buddy crab.ts `classify`), the checks of made
// acts, emotes and skins (clawd clawd-sim.ts `routineFrom`, `emoteFrom`, `skinFrom`, cut to what this body can
// show), a quadrant preview for /clawd ... preview, and the model prompts of the manual makers and the autopicker.
import type { ActStep, EmoteArt, Mood, PropArt, Routine, SkinArt, ToolArt } from '../types'

// --- crab-buddy: the mood a main-session tool call starts (crab.ts `classify`, unchanged but for the return type) ---
const TEST = /\b(pytest|jest|vitest|unittest|rspec|phpunit|plugin test|(npm|pnpm|yarn|bun|go|cargo|deno|playwright|dotnet|mvn|gradle|gradlew|swift|make) test)\b/
const LOOK = /^(cd|ls|tree|pwd|cat|head|tail|less|wc|file|stat|which|echo|grep|rg|fd|find|jq|diff|sed -n|git (status|log|diff|show|blame))\b/
const reads = (cmd: string) => !/(?<![0-9&])>/.test(cmd) && cmd.split(/&&|\|\||;|\|/).every(s => LOOK.test(s.trim()))
const INSTALL = /\b((npm|pnpm|yarn|bun) (i|install|add)|pip3? install|uv (add|pip install|tool install)|brew install)\b/

export function classify(tool: string, args: Record<string, unknown>): Mood {
  if (/^(EnterPlanMode|ExitPlanMode|TodoWrite)$/.test(tool) || /work_state/i.test(tool)) return 'plan'
  if (tool === 'Skill') return 'skill'
  if (/^mcp__/i.test(tool)) return /browser|chrome|playwright|computer[-_]use/i.test(tool) ? 'browse' : 'mcp'
  if (tool === 'AskUserQuestion') return 'ask'
  if (tool === 'Agent' || tool === 'Task') return 'sub'
  if (/^(WebSearch|WebFetch)$/.test(tool)) return 'web'
  if (/^(Read|Grep|Glob|LS)$/.test(tool)) return 'read'
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) return 'build'
  if (tool !== 'Bash') return 'think'
  const cmd = typeof args.command === 'string' ? args.command : ''
  if (TEST.test(cmd)) return 'test'
  if (/(^|[\s;&|/])(codex|agy)\s/.test(cmd)) return 'codex'
  if (/\bgit (commit|push)\b/.test(cmd)) return 'git'
  if (/\bgit\s+(pull|fetch|merge|rebase|checkout|switch|stash)\b/.test(cmd)) return 'sync'
  if (/\b(docker|kubectl|vercel)\b|\bgh\s+(pr\s+create|release)\b|\bfly\s+deploy\b|\bnpm\s+publish\b/.test(cmd)) return 'ship'
  if (/^\s*playwright-cli\b/.test(cmd)) return 'browse'
  if (INSTALL.test(cmd)) return 'inst'
  if (reads(cmd)) return 'read'
  return 'build'
}
/** Moods that last only while their tool runs; after it Claude is thinking again (crab.ts BRIEF). */
export const BRIEF: ReadonlySet<Mood> = new Set<Mood>(['ask', 'sub', 'codex', 'git', 'inst', 'test', 'sync', 'ship', 'skill', 'plan', 'mcp'])

// --- clawd: acts -----------------------------------------------------------------------------------------------------
/** The acts that play by name, with what each looks like (clawd PICKABLE, plus clawd-life's backflip and dance). */
export const BUILTIN: Record<string, string> = {
  idle: 'stands and looks around',
  wander: 'walks somewhere nearby',
  run: 'runs across the band',
  hop: 'a small hop',
  jump: 'a big leap sideways',
  celebrate: 'two hops with sparks, then a wave',
  trip: 'trips, lies flat with dizzy stars, gets up',
  wave: 'waves',
  look: 'turns left and right',
  think: 'a question mark over its head',
  chase: 'chases a sparkle and jumps to catch it',
  peek: 'runs off one edge and comes back from the other',
  alert: 'an exclamation mark and a hop',
  backflip: 'a backflip',
  dance: 'dances with its arms up',
}
const STEP_ONLY = ['pose', 'mark', 'sparks', 'move', 'play', 'emote']
const STEP_KINDS = [...Object.keys(BUILTIN), ...STEP_ONLY]
const ARMS = ['out', 'up', 'down', 'wave', 'flail', 'none']
const EYES = ['open', 'closed', 'wide']
const SHAPES = ['normal', 'squash', 'stretch', 'flat']
const GLYPHS = ['!', '?', '*', '+', '~', 'z', 'o', '^', '#']
export const MAX_STEPS = 12
const NAME = /^[a-z][a-z0-9_]{1,30}$/

export function parseJson(text: string): Record<string, unknown> | null {
  const a = text.indexOf('{'), b = text.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  try {
    const v: unknown = JSON.parse(text.slice(a, b + 1))
    return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function nameOf(r: Record<string, unknown>): { name: string; title: string } | string {
  const name = typeof r.name === 'string' ? r.name : ''
  if (!NAME.test(name)) return `bad name ${JSON.stringify(r.name)}`
  if (STEP_KINDS.includes(name) || RESERVED.includes(name)) return `${name} is a built-in name`
  const title = typeof r.title === 'string' ? r.title.trim().slice(0, 80) : ''
  if (!title) return 'no title'
  return { name, title }
}
/** Words /clawd itself takes. */
export const RESERVED = ['help', 'demo', 'list', 'on', 'off', 'act', 'emote', 'skin', 'autopick', 'season', 'none', 'auto', 'made', 'acts', 'emotes', 'skins', 'create', 'change', 'delete', 'preview', 'now', 'haiku']

/** Checks an act from a file or a model (clawd `routineFrom`); the act, or what is wrong with it. */
export function routineFrom(raw: unknown): Routine | string {
  if (typeof raw !== 'object' || raw === null) return 'not an object'
  const r = raw as Record<string, unknown>
  const named = nameOf(r)
  if (typeof named === 'string') return named
  if (!Array.isArray(r.steps) || r.steps.length === 0) return 'no steps'
  const steps: ActStep[] = []
  for (const one of r.steps.slice(0, MAX_STEPS)) {
    const s = (typeof one === 'object' && one !== null ? one : {}) as Record<string, unknown>
    const kind = typeof s.do === 'string' ? s.do : ''
    if (!STEP_KINDS.includes(kind)) return `unknown step ${JSON.stringify(s.do)}`
    const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined)
    const one_ = <T>(v: unknown, from: readonly T[]) => (from.includes(v as T) ? (v as T) : undefined)
    const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)
    const step: ActStep = { do: kind }
    const set = <K extends keyof ActStep>(key: K, value: ActStep[K] | undefined) => { if (value !== undefined) step[key] = value }
    set('to', num(s.to, 0, 1))
    set('dir', s.dir === -1 || s.dir === 1 ? s.dir : undefined)
    set('n', num(s.n, 1, kind === 'sparks' ? 8 : 3))
    set('height', num(s.height, 1, 6))
    set('dur', kind === 'emote' ? num(s.dur, 1, 20) : num(s.dur, 0.2, 4))
    set('arms', one_(s.arms, ARMS))
    set('eyes', one_(s.eyes, EYES))
    set('shape', one_(s.shape, SHAPES))
    set('look', s.look === -1 || s.look === 0 || s.look === 1 ? s.look : undefined)
    set('up', bool(s.up))
    set('sit', bool(s.sit))
    set('sparks', bool(s.sparks))
    set('wrap', bool(s.wrap))
    set('speed', s.speed === 'walk' || s.speed === 'run' ? s.speed : num(s.speed, 0.25, 4))
    set('ease', bool(s.ease))
    if (kind === 'mark') {
      if (typeof s.glyph !== 'string' || !GLYPHS.includes(s.glyph)) return `bad glyph ${JSON.stringify(s.glyph)}`
      step.glyph = s.glyph
    }
    if (kind === 'emote' || kind === 'play') {
      if (typeof s.name !== 'string' || !NAME.test(s.name)) return `bad ${kind} name ${JSON.stringify(s.name)}`
      if (kind === 'play' && s.name === named.name) return `${named.name} plays itself`
      step.name = s.name
    }
    steps.push(step)
  }
  return { ...named, steps }
}

// --- clawd: emotes (things only) and skins, sized for this band -------------------------------------------------------
const PROP_MAX_W = 8, PROP_MAX_H = 6, TOOL_MAX_W = 8, TOOL_MAX_H = 6
export const SKIN_MAX_W = 20, SKIN_MAX_H = 9 // px (accepted; kept from v1 so stored skins stay valid)
export const SKIN_FIT_H = 7 // px with the legs: what shows whole in the 4-row band (feet on px row 6, 2 x 2 px a cell); taller is cut at the top
const colorOf = (v: unknown) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : undefined)

function pixelRows(v: unknown, marks: string): string[] | undefined {
  if (!Array.isArray(v) || !v.every(line => typeof line === 'string')) return undefined
  const other = new RegExp(`[^${marks}]`, 'g')
  const lines = (v as string[]).map(line => line.replace(other, '.'))
  const isEmpty = (line: string | undefined) => line !== undefined && !/[^.]/.test(line)
  while (isEmpty(lines[0])) lines.shift()
  while (isEmpty(lines[lines.length - 1])) lines.pop()
  return lines.length > 0 ? lines : undefined
}
const widest = (rows: string[]) => Math.max(...rows.map(r => r.length))

function propOf(raw: unknown, dur: number, accent: string): PropArt | string {
  if (typeof raw !== 'object' || raw === null) return 'not an object'
  const r = raw as Record<string, unknown>
  const rows = pixelRows(r.rows, '#+')
  if (!rows) return 'no rows'
  if (widest(rows) > PROP_MAX_W) return `rows are ${widest(rows)} wide, at most ${PROP_MAX_W}`
  if (rows.length > PROP_MAX_H) return `rows are ${rows.length} high, at most ${PROP_MAX_H}`
  const color = r.color === undefined ? accent : colorOf(r.color)
  if (color === undefined) return `bad color ${JSON.stringify(r.color)}, want #rrggbb`
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
  const keys = Array.isArray(r.path) ? r.path : [{ t: 0, x: 0, y: 0 }]
  const path: PropArt['path'] = []
  for (const key of keys.slice(0, 8)) {
    const k = (typeof key === 'object' && key !== null ? key : {}) as Record<string, unknown>
    const t = num(k.t), y = num(k.y)
    if (t === undefined || y === undefined) return 'a path key needs t and y'
    if (t < 0 || t > dur) return `path t ${t} is outside 0 to dur (${dur})`
    if (t < (path[path.length - 1]?.t ?? 0)) return 'path keys are not in time order'
    path.push({ t, x: Math.min(40, Math.max(-40, num(k.x) ?? 0)), y: Math.min(6, Math.max(0, y)) })
  }
  return { rows, color, x: Math.min(30, Math.max(-30, Math.round(num(r.x) ?? -12))), path }
}

function toolOf(raw: unknown, accent: string): ToolArt | string {
  if (typeof raw !== 'object' || raw === null) return 'not an object'
  const r = raw as Record<string, unknown>
  const rows = pixelRows(r.rows, '#+')
  if (!rows) return 'no rows'
  if (widest(rows) > TOOL_MAX_W) return `rows are ${widest(rows)} wide, at most ${TOOL_MAX_W}`
  if (rows.length > TOOL_MAX_H) return `rows are ${rows.length} high, at most ${TOOL_MAX_H}`
  const color = r.color === undefined ? accent : colorOf(r.color)
  if (color === undefined) return `bad color ${JSON.stringify(r.color)}, want #rrggbb`
  return { rows, color }
}

/** An emote that adds a thing (prop, tool or both). One that would change the body is refused: this mod keeps its creature. */
export function emoteFrom(raw: unknown): EmoteArt | string {
  if (typeof raw !== 'object' || raw === null) return 'not an object'
  const r = raw as Record<string, unknown>
  const named = nameOf(r)
  if (typeof named === 'string') return named
  if (r.shapes !== undefined && r.shapes !== null) return 'body-changing emotes are not supported here (use a skin)'
  const accent = colorOf(r.accent) ?? '#F0F0F0'
  const dur = typeof r.dur === 'number' && Number.isFinite(r.dur) ? Math.min(20, Math.max(3, r.dur)) : 8
  const prop = r.prop === undefined || r.prop === null ? null : propOf(r.prop, dur, accent)
  if (typeof prop === 'string') return `prop: ${prop}`
  const tool = r.tool === undefined || r.tool === null ? null : toolOf(r.tool, accent)
  if (typeof tool === 'string') return `tool: ${tool}`
  if (!prop && !tool) return 'no prop or tool'
  return { ...named, accent, dur, prop, tool }
}

/** A skin: the normal shape (and optional squash shape) of a body up to 20 x 9 px (SKIN_FIT_H px show whole). */
export function skinFrom(raw: unknown): SkinArt | string {
  if (typeof raw !== 'object' || raw === null) return 'not an object'
  const r = raw as Record<string, unknown>
  const named = nameOf(r)
  if (typeof named === 'string') return named
  const color = colorOf(r.color)
  if (color === undefined) return `bad color ${JSON.stringify(r.color)}, want #rrggbb`
  const shapes = (typeof r.shapes === 'object' && r.shapes !== null ? r.shapes : {}) as Record<string, unknown>
  const normal = pixelRows(shapes.normal, '#o+')
  if (!normal) return 'no normal shape'
  const squash = pixelRows(shapes.squash, '#o+') ?? normal
  const legLength = typeof r.legLength === 'number' && Number.isFinite(r.legLength) ? Math.min(2, Math.max(0, Math.round(r.legLength))) : 1
  for (const [what, rows, extra] of [['normal', normal, legLength], ['squash', squash, 0]] as const) {
    if (widest(rows) > SKIN_MAX_W) return `${what} is ${widest(rows)} wide, at most ${SKIN_MAX_W}`
    if (rows.length + extra > SKIN_MAX_H) return `${what} is ${rows.length + extra} high with its legs, at most ${SKIN_MAX_H}`
  }
  const legs = (Array.isArray(r.legs) ? r.legs : []).filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < widest(normal) - 1).slice(0, 8)
  return { ...named, color, accent: colorOf(r.accent) ?? '#F0F0F0', normal, squash, legs, legLength }
}

// --- previews --------------------------------------------------------------------------------------------------------
/** Pixel rows as quadrant-block text (2 x 2 px a cell, as the band draws them; clawd QUAD), for a command's output. */
const QUAD = [' ', '▘', '▝', '▀', '▖', '▌', '▞', '▛', '▗', '▚', '▐', '▜', '▄', '▙', '▟', '█']
export function quadrants(rows: string[]): string[] {
  const w = widest(rows), h = Math.ceil(rows.length / 2) * 2
  const on = (x: number, y: number) => { const c = rows[y]?.[x]; return c !== undefined && c !== '.' && c !== 'o' }
  const out: string[] = []
  for (let y = 0; y < h; y += 2) {
    let line = ''
    for (let x = 0; x < w; x += 2) {
      const v = (on(x, y) ? 1 : 0) | (on(x + 1, y) ? 2 : 0) | (on(x, y + 1) ? 4 : 0) | (on(x + 1, y + 1) ? 8 : 0)
      line += QUAD[v] ?? ' '
    }
    out.push(line.replace(/\s+$/, ''))
  }
  return out
}

export function describeSteps(r: Routine): string {
  return r.steps.map((s, i) => `${i + 1}. ${Object.entries(s).filter(([k]) => k !== 'worn' && k !== 'inner').map(([k, v]) => (k === 'do' ? String(v) : `${k}=${JSON.stringify(v)}`)).join(' ')}`).join('\n')
}

// --- prompts (clawd MAKE_SYSTEM / makePrompt / PICK_SYSTEM, rewritten for this body) ----------------------------------
export const MAKE_SYSTEM =
  'You write short choreographies and pixel drawings for a small orange creature (the Claude Code logo) that lives ' +
  'in a terminal band 4 rows high, in the right part of the band. Reply with one JSON object and nothing else.'

export function actPrompt(name: string, what: string, emotes: string[], made: string[], old?: Routine): string {
  return [
    old ? `Change the steps of the act "${name}" (${old.title}).` : `Write the steps for a new act named "${name}".`,
    `What it should show: ${what || name.replace(/_/g, ' ')}`,
    ...(old ? [`The act now: ${JSON.stringify({ steps: old.steps })}`, 'Make the change asked for and keep the rest.'] : []),
    '',
    'The creature is the Claude logo: 8 cells wide with its arms and 3 rows tall; it can rise 2 px (one cell is 2 x 2 px). Steps play one',
    'after another; the act should last 3 to 12 seconds. A step is an object with "do" and optional fields:',
    '- idle {dur}, wave {dur}, look {dur}, think {dur}: dur in seconds 0.2-4.',
    '- wander {to}, run {to}: walk or run to a spot, to from 0 (left edge of its area) to 1 (right edge).',
    '  run {wrap true, dir -1|1}: runs off the edge in dir and comes back in from the other edge.',
    '- move {to, speed}: speed "walk", "run" or a number of walking speeds 0.25-4.',
    '- hop {n 1-3, height 1-6, sparks true|false}. jump {dir -1|1}: a big leap. backflip. dance..',
    '- celebrate, trip, chase (a sparkle), peek, alert.',
    '- pose {dur, shape normal|squash|stretch|flat, sit}.',
    '- arms (out, up, down, wave, flail, none), eyes (open, closed, wide) and up true (looks up) may be added to idle, wander, run, move, pose.',
    '- mark {glyph}: one of ! ? * + ~ z o ^ # over its head. sparks {n 1-8}.',
    `- emote {name, dur 1-20}: holds a thing for a while. Emotes: ${emotes.join(', ') || 'none yet'}.`,
    `- play {name}: plays a made act's steps. Made acts: ${made.join(', ') || 'none yet'}.`,
    `At most ${MAX_STEPS} steps. Return {"title": "what it shows, under 80 characters", "steps": [...]}.`,
  ].join('\n')
}

export function emotePrompt(name: string, what: string, old?: EmoteArt): string {
  return [
    old ? `Redraw the emote "${name}" (${old.title}). It is now: ${JSON.stringify({ prop: old.prop, tool: old.tool, accent: old.accent, dur: old.dur })}` : `Draw a new emote named "${name}".`,
    `What it should show: ${what || name.replace(/_/g, ' ')}`,
    '',
    'An emote is a thing the creature holds (tool) or sets beside it (prop) for dur seconds (3-20). Draw it as',
    'pixel rows: "#" the thing\'s color, "+" the accent color, "." empty. Pixels are drawn 2 wide x 2 tall per',
    'terminal cell, so keep shapes simple and bold.',
    `- tool: {"rows": [...], "color": "#rrggbb"}, at most ${TOOL_MAX_W} wide and ${TOOL_MAX_H} high, held in front of the creature.`,
    `- prop: {"rows": [...], "color": "#rrggbb", "x": px from the creature's centre (-30..30, forward positive),`,
    `  "path": [{"t": s, "x": px, "y": px above the floor 0-6}, ...]}, at most ${PROP_MAX_W} wide and ${PROP_MAX_H} high.`,
    'Return {"title": "what it shows, under 80 characters", "accent": "#rrggbb", "dur": 8, "tool": {...} or null, "prop": {...} or null}.',
  ].join('\n')
}

export function skinPrompt(name: string, what: string, old?: SkinArt): string {
  return [
    old ? `Redraw the skin "${name}" (${old.title}). It is now: ${JSON.stringify({ shapes: { normal: old.normal, squash: old.squash }, legs: old.legs, legLength: old.legLength, color: old.color, accent: old.accent })}` : `Draw a new skin named "${name}".`,
    `What it should look like: ${what || name.replace(/_/g, ' ')}`,
    '',
    'A skin is a body the creature wears instead of its own. Draw it as pixel rows: "#" body, "o" an eye (a hole),',
    '"+" accent, "." empty. Pixels are drawn 2 wide x 2 tall per terminal cell, so keep shapes simple and bold.',
    `shapes.normal: at most ${SKIN_MAX_W} wide and ${SKIN_FIT_H} high including the legs; shapes.squash: the body`,
    'squashed for jumps (optional). legs: the columns of its legs, drawn legLength (0-2) px below normal, which',
    'alternate when it walks. For reference, the creature\'s own body is the logo, 12 x 4 px with arms 2 px out a side:',
    '"############", "##o######o##", "############", "############", arms on the third row, legs at 1, 3, 8, 10.',
    'Return {"title": "under 80 characters", "color": "#rrggbb", "accent": "#rrggbb", "shapes": {"normal": [...], "squash": [...]}, "legs": [...], "legLength": 1}.',
  ].join('\n')
}

export const PICK_SYSTEM =
  'You direct a small orange creature (the Claude Code logo) that runs around in a band above the prompt of a ' +
  'Claude Code session. You pick what it plays next so it fits what is going on. Reply with one JSON object and nothing else.'

export function pickPrompt(feed: string[], acts: string[], mood: string, time: string, recent: string[]): string {
  return [
    '<new_since_your_last_pick>',
    ...(feed.length > 0 ? feed : ['(nothing new)']),
    '</new_since_your_last_pick>',
    `<situation>local time: ${time}; the creature shows: ${mood}; your recent picks, newest first: ${recent.join(', ') || 'none'}</situation>`,
    '<acts>',
    ...acts,
    '</acts>',
    'Return {"play": "<a name from <acts>>", "times": 1, "why": "a few words"}. Vary the acts; quiet moments suit calm acts.',
    'Return {"play": null} when nothing should change.',
  ].join('\n')
}
