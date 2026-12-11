// clawd-life band: ONE Claude creature in the right part of the band above the prompt.
// v2 (2026-12-11): the body is clawd's Clawd (Probst1nator/clawd, MIT; clawd-sim.ts `SHAPES`, `MINI_SHAPES`,
// `drawBody`, `drawWorn`, `drawTool`, `brickSpot`/`drawPile`, `frameCells`), drawn programmatically at quadrant-block
// resolution (2 x 2 px per cell) with its shapes, eyes, arm poses, animated legs, facing and the logo's orange.
// Movement after clawd (walking, running, leaping jumps, chasing sparks, sleeping, mini creatures for subagents,
// acts made of steps); meaning after crab-buddy (pvjbuilds/crab-buddy, MIT: a scene per mood, calendar looks,
// petting). A Client module: it animates on the terminal's own frame clock, so no hook runs per frame and nothing
// costs tokens. It pauses while the window is unfocused, holds still under reduce-motion and calls setState only when
// the drawn rows change.
import type { ClientModule } from 'claude-code'
import type { ActStep, Cue, EmoteArt, MiniInfo, SkinArt } from '../types'
import { dayOf, type FestDef, FESTS, festNow, sayOf } from './fest'

type Props = { mood: string; moodN: number; isBusy: boolean; isResting?: boolean; cues: string; minis: string; skin: string; season: string }

// --- constants ---------------------------------------------------------------------------------------------------
const TICK = 120 // ms per animation step (clawd-life)
const ROWS = 4 // band height in rows
const PXH = ROWS * 2 // pixel rows: 2 x 2 px per cell (quadrant blocks)
const GROUND = PXH - 2 // the feet's pixel row: the upper half of the last row, as in the logo (clawd `ground`)
const MAX_LIFT = 2 // px above the ground the standing body can rise in a 4-row band (clawd `headroom`)
const BAND_START = 0.62 // the creature lives from this share of the width to the right edge (2026-12-10)
const CW = 9 // the creature's box in cells (18 px): 1 px margin, arm 2 px, body 12 px, arm 2 px, 1 px margin.
// The body starts on an odd px (BODY_AT), so a creature standing on a whole cell is drawn exactly as the logo:
// ` ▐▛███▜▌` / `▝▜█████▛▘` / `  ▘▘ ▝▝`.
const BODY_AT = 3 // px from the box's left edge to the normal body's left edge
const WALK = 1 / 3 // cells per tick: one cell per 360 ms (user)
const RUN = 1 // cells per tick while running
const NAP_AFTER = 180_000 // ms without a session event before it dozes (clawd SLEEP_AFTER_S)
const LONG = 5 * 60_000 // a turn past this sweats (crab-buddy LONG)
const HOLD = 5_000 // a held mood (result, error, done) shows this long (crab-buddy HOLD/DONE)
const MIN_SHOW = 3_000 // each queued mood shows at least this long (fix 2026-12-11: brief moods were skipped)
const DWELL = 5_000 // any other mood holds at least this long before the next replaces it (crab-buddy DWELL, shortened)
const SCENE_MS = 42_000 // a calendar scene plays this long (crab-buddy idle take)
const MAX_PARTS = 60

const O = '#D97757', G = '#8E929A', BROWN = '#7A4A26', BRICK = '#B5532F', GOLD = '#FFC857'
const SNOOZE = '#A8B4FF', WHITE = '#F0F0F0', SWEAT = '#7FD4FF', RED = '#E24B4A', GREEN = '#1D9E75', BLUE = '#378ADD'
const PINK = '#F28CB1', DIM = '#9A9890', GLASS = '#BFE3FF', TAN = '#C8A165'
const MARKS: Record<string, string> = { '!': WHITE, '?': WHITE, '*': GOLD, '+': GOLD, '~': SWEAT, z: SNOOZE, o: SWEAT, '^': WHITE, '#': O }
// Quadrant glyph by mask: upper-left 1, upper-right 2, lower-left 4, lower-right 8 (clawd QUAD)
const QUAD = [' ', '▘', '▝', '▀', '▖', '▌', '▞', '▛', '▗', '▚', '▐', '▜', '▄', '▙', '▟', '█']

// --- clawd's body (clawd-sim.ts SHAPES / MINI_SHAPES, sizes in px) --------------------------------------------------
type Shape = 'normal' | 'squash' | 'stretch' | 'flat'
type Arms = 'out' | 'up' | 'down' | 'wave' | 'flail' | 'none'
type Eyes = 'open' | 'closed' | 'wide' | 'down'
type Gait = 'none' | 'walk' | 'run'
type Size = { w: number; h: number; eyes: [number, number]; eyeRow: number; armRow: number }
// `normal` is the logo: 12 x 4 with eye holes at x 2 and 9 on row 1, arms on row 2 and four one-pixel legs below.
const SHAPES: Record<Shape, Size> = {
  normal: { w: 12, h: 4, eyes: [2, 9], eyeRow: 1, armRow: 2 },
  squash: { w: 14, h: 3, eyes: [3, 10], eyeRow: 1, armRow: 1 },
  stretch: { w: 10, h: 5, eyes: [2, 7], eyeRow: 1, armRow: 2 },
  flat: { w: 16, h: 2, eyes: [3, 12], eyeRow: 0, armRow: 1 },
}
// A mini is half the logo: 6 x 3 with eye holes at x 1 and 4 on row 1, one pixel of arm a side and two legs.
const MINI_SHAPES: Record<Shape, Size> = {
  normal: { w: 6, h: 3, eyes: [1, 4], eyeRow: 1, armRow: 2 },
  squash: { w: 8, h: 2, eyes: [2, 5], eyeRow: 0, armRow: 1 },
  stretch: { w: 6, h: 4, eyes: [1, 4], eyeRow: 1, armRow: 2 },
  flat: { w: 9, h: 1, eyes: [2, 6], eyeRow: 0, armRow: 0 },
}
/** How the body looks this tick (clawd Body's intent fields), apart from where it is and how it moves. */
type Look = { shape: Shape; arms: Arms; eyes: Eyes; sit: boolean; upside: boolean; up: boolean }
const L0: Look = { shape: 'normal', arms: 'out', eyes: 'open', sit: false, upside: false, up: false }
/** Named poses: the beat tables and the scenes speak in these. */
const POSES: Record<string, Look> = {
  stand: L0,
  blink: { ...L0, eyes: 'closed' },
  wave: { ...L0, arms: 'wave' },
  dance: { ...L0, arms: 'flail' },
  cheer: { ...L0, arms: 'up' },
  tuck: { ...L0, shape: 'squash' },
  stretch: { ...L0, shape: 'stretch', arms: 'up' },
  flat: { ...L0, shape: 'flat' },
  flip: { ...L0, upside: true },
  sit: { ...L0, sit: true },
  doze: { ...L0, sit: true, eyes: 'closed', arms: 'down' },
  sleep: { ...L0, eyes: 'closed', arms: 'none' }, // in bed (2026-12-11)
  lounge: { ...L0, eyes: 'closed' }, // on the beach: drawn by drawLounge
}
const ARM_NAMES: Arms[] = ['out', 'up', 'down', 'wave', 'flail', 'none']
const SHAPE_NAMES: Shape[] = ['normal', 'squash', 'stretch', 'flat']

// --- pixel sprites (2 x 2 px per cell; each char a colour key of the sprite's palette, '.' empty) ------------------
// All are drawn for a creature facing right (forward = +x) and mirrored when it faces left; `Y` is the top px row.
// Things it holds (hammer, magnifier) start right at the hand; things set down are an even number of px wide and
// stand 1 px off, so they fill their own cells (a pixel sharing a cell with the arm's tip loses its colour).
type Sprite = { rows: string[]; pal: Record<string, string> }
const sp = (pal: Record<string, string>, ...rows: string[]): Sprite => ({ rows, pal })
const wide = (s: Sprite) => Math.max(...s.rows.map(r => r.length))
// what it builds (2026-12-11: a castle or a car, not random bricks): 16 x 7 px, the last row on the ground
const STONE = '#B9B2A6', TYRE = '#4A4A52', DOOR = '#5E3418' // not the hammer handle's brown
export const BUILDS: Sprite[] = [
  // castle: two towers, a flag, a door
  sp({ s: STONE, r: RED, b: DOOR },
    '.......brrr.....',
    'ss..ss.b..ss..ss',
    'ssssss.b..ssssss',
    'ssssssssssssssss',
    'ssbbssssssssbbss',
    'ssssssbbbbssssss',
    'ssssssbbbbssssss'),
  // car: cabin with two windows, headlight, two wheels
  sp({ r: RED, w: GLASS, k: TYRE, y: GOLD },
    '................',
    '....rrrrrrrr....',
    '...rwwwrrwwwr...',
    '..rrwwwrrwwwrr..',
    'rrrrrrrrrrrrrryy',
    'rrkkkkrrrrkkkkrr',
    '..kkkk....kkkk..'),
  // house: roof, window, door
  sp({ r: BRICK, t: TAN, w: GLASS, b: DOOR },
    '......rrrr......',
    '....rrrrrrrr....',
    '..rrrrrrrrrrrr..',
    'rrrrrrrrrrrrrrrr',
    '..ttwwttttbbtt..',
    '..ttwwttttbbtt..',
    '..ttttttttbbtt..'),
]
type Brick = { x: number; y: number; c: string }
/** A build as bricks of up to 2 px in one row, in the order they are laid: bottom row first, hammer side outwards. */
function bricksOf(s: Sprite): Brick[][] {
  const out: Brick[][] = []
  for (let y = s.rows.length - 1; y >= 0; y--) for (let x = 0; x < wide(s); x += 2) {
    const brick: Brick[] = []
    for (let dx = 0; dx < 2; dx++) { const c = s.pal[s.rows[y]?.[x + dx] ?? '.']; if (c) brick.push({ x: x + dx, y, c }) }
    if (brick.length > 0) out.push(brick)
  }
  return out
}
const PLANS = BUILDS.map(bricksOf)
// held in front at eye height; the grip (bottom-left) touches the hand
const MAGNIFIER = sp({ g: G, l: GLASS, b: BROWN }, '.ggg.', 'gl..g', 'g...g', '.ggg.', 'b....')
// the hammer, handle toward the creature: up (head high over the grip), down (head on the ground, handle level)
const HAMMER_UP = sp({ g: G, b: BROWN }, 'ggg', 'ggg', '.b.', '.b.', 'bb.')
const HAMMER_DOWN = sp({ g: G, b: BROWN }, '.....gg', 'bbbbbgg', '.....gg', '.....gg')
const HAMMER_UP_Y = 0, HAMMER_DOWN_Y = 3 // grip on the arm row (px 4) of the standing body
// a conical lab flask in outline: lip, hollow neck, sloping sides, liquid in the bottom
const FLASK = sp({ w: WHITE, f: GREEN }, '..wwww..', '..w..w..', '..w..w..', '..wffw..', '.wffffw.', 'wwwwwwww')
const BOX = sp({ y: TAN, b: BROWN }, 'yyyy', 'ybby', 'yyyy')
const ROCKET = sp({ w: WHITE, r: RED, b: BLUE, y: GOLD }, '.rr.', '.ww.', 'wbbw', 'wwww', 'r..r', '.yy.')
const PLUG = sp({ g: G }, 'g..g', 'g..g', 'gggg', '.gg.', '..g.')
const SCREEN = sp({ g: G, b: BLUE }, 'gggggg', 'gbbbbg', 'gbbbbg', 'gggggg', '..gg..')
const CLIPBOARD = sp({ w: WHITE, b: BROWN, g: GREEN }, '.bb.', 'wwww', 'wgww', 'wwww', 'wgww')
const BRANCH = sp({ g: GREEN }, 'g..g', 'g..g', 'g.g.', 'gg..', 'g...')
const BOOK = sp({ y: GOLD, w: WHITE, b: BLUE }, '..y...', '......', 'ww.ww.', 'wwwwww', 'bbbbbb')
const MOON = sp({ y: GOLD }, '.yy', 'yy.', 'yy.', '.yy')
const SUN = sp({ y: GOLD }, 'y.y.y', '.yyy.', 'yyyyy', '.yyy.', 'y.y.y')
const CHAIR = sp({ b: BLUE, w: WHITE }, 'b.....', '.bwwww', '..b..b', '.b...b')
const BALL = sp({ r: RED, w: WHITE }, '.rw.', 'rwwr', 'rwwr', '.wr.')
const KITE = sp({ r: RED, y: GOLD }, '.r.', 'rry', '.y.')
// hats sit on the 12 px head: two rows above its top
const SANTA_HAT = sp({ r: RED, w: WHITE }, '...rrrrrr.w.', '.wwwwwwwwww.')
const PARTY_HAT = sp({ b: BLUE, y: GOLD }, '.....by.....', '....bybb....')

// --- calendar (crab-buddy crab.ts `season`) ---------------------------------------------------------------------
// A festival (fest.ts) replaces the weekday looks; 'christmas' and 'newYear' are festivals too.
type Season = string
const SEASONS: Season[] = ['friday', 'weekend', 'sundayNight']
function season(now: number, force: string): Season | undefined {
  if (SEASONS.includes(force)) return force
  const f = festNow(now, FESTS[force] ? force : '')
  if (f) return f.id
  const d = new Date(now), weekday = d.getDay(), hour = d.getHours()
  if (weekday === 5 && hour >= 16) return 'friday'
  if (weekday === 6 || (weekday === 0 && hour < 18)) return 'weekend'
  if (weekday === 0) return 'sundayNight'
  return undefined
}

// --- world ---------------------------------------------------------------------------------------------------------
type Beat = [pose: string, lift: number, fwd: number] // lift: px above the ground (0..MAX_LIFT); fwd: cells
type Op =
  | { k: 'beats'; beats: Beat[]; i: number }
  | { k: 'hold'; ticks: number; i: number; pose: string; lift: number; over: Partial<Look> | null; look: boolean; gaze: number }
  | { k: 'goto'; toF: number; to: number | null; speed: number; over: Partial<Look> | null }
  | { k: 'off'; dir: number; phase: number; back: number }
  | { k: 'chase'; i: number }
  | { k: 'fx'; fx: 'mark' | 'sparks' | 'emote' | 'face' | 'confetti' | 'hearts'; ch: string; color: string; n: number; emote: EmoteArt | null }
type Part = { x: number; y: number; vx: number; vy: number; g: number; age: number; life: number; ch: string; c: string }
type Mini = { id: string; c: string; x: number; to: number; walked: number; dir: number; leaving: boolean }
type World = {
  t: number
  x: number // the box's left cell; fractional while walking (drawn at the nearest px)
  dir: number; pose: string; lift: number
  gait: Gait; walked: number; gaze: number; over: Partial<Look> | null // this tick's motion, gaze and look overrides
  ops: Op[]
  mood: string; moodN: number; until: number; busy: boolean; turnAt: number; lastActive: number
  shown: string; shownAt: number
  cueN: number
  parts: Part[]
  spark: { x: number; y: number; vx: number } | null
  plan: number // which of BUILDS it is building
  laid: number // bricks of it laid so far
  resting: boolean // the last tool has returned
  show: string // the idle show's scene now ('idle' between scenes)
  showUntil: number // when it moves on; 0 = not idling
  bag: string[] // scenes still to come this round
  singUntil: number // tick until which it sings because it was asked to (/clawd sing)
  thinkAt: number // tick the thinking show is counted from
  thinkN: number // thinking scenes so far: they start with the brain and the song in turn
  isFloating: boolean
  queue: string[] // moods seen but not yet shown, oldest first (max 5)
  pileX: number // px of the build's edge nearest the hammer (set when a build starts)
  pileDir: number // which side of the creature it stands: -1 left, 1 right
  buildX: number // where the creature stands while hammering; -1 = no build yet
  minis: Mini[]
  mark: { ch: string; c: string; until: number } | null
  emote: { art: EmoteArt; from: number; until: number; dir: number; x: number } | null
  pet: 'none' | 'held'
  nextAt: number // tick of the next ambient choice
  force: string // a calendar look forced by /clawd season
  skinJson: string
  skin: SkinArt | null
  sceneAt: number // tick the shown scene began (fun and festival scenes count from it)
  spot: number // where a fun or festival scene happens (box cell)
  rival: number // the second Clawd's box cell in a duel or a dance; UNPLACED = none
  sv: Record<string, number> // the scene's own counters, cleared when the scene changes
  forceShow: string; forceUntil: number // /clawd show <scene>: tick until which it plays
  said: string[] // festivals announced this session, as 'date:id'
  sayUntil: number; sayText: string // the announcement being spoken
  festId: string // the festival of the festival scene now playing
  sleeping: boolean // in bed: only the user wakes it (2026-12-11: heartbeats and autopick made it jump in its sleep)
  festAt: number // ms when a festival scene last began
}
type State = { w: World; key: string }

/** The band's time source: Date.now, swappable by the tests (whose Date.now cannot be replaced). */
export const clock = { now: (): number => Date.now() }

const rnd = (lo: number, hi: number) => lo + Math.random() * (hi - lo)
const pick = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)] as T
const ticks = (s: number) => Math.max(1, Math.round((s * 1000) / TICK))
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// not `x < 0`: in the floating box the left edge is 0, and walking off it goes below
const UNPLACED = -999

function fresh(p: Props, now: number): World {
  return {
    t: 0, x: UNPLACED, dir: -1, pose: 'stand', lift: 0, gait: 'none', walked: 0, gaze: 0, over: null, ops: [],
    mood: p.mood, moodN: p.moodN, until: 0, busy: p.isBusy, turnAt: now, lastActive: now,
    shown: p.mood, shownAt: now, cueN: maxCue(p), parts: [], spark: null, plan: Math.floor(Math.random() * PLANS.length), laid: 0, resting: false, show: 'idle', showUntil: 0, bag: [], singUntil: 0, thinkAt: 0, thinkN: 0, isFloating: false, queue: [], pileX: -1, pileDir: 1, buildX: -1,
    minis: [], mark: null, emote: null, pet: 'none', nextAt: 10, force: p.season, skinJson: '', skin: null,
    sceneAt: 0, spot: 0, rival: UNPLACED, sv: {}, forceShow: '', forceUntil: 0, said: [], sayUntil: 0, sayText: '', festId: '', sleeping: false, festAt: -1e15,
  }
}
const parse = <T,>(s: string, fallback: T): T => { try { return s ? (JSON.parse(s) as T) : fallback } catch { return fallback } }
const maxCue = (p: Props) => parse<Cue[]>(p.cues, []).reduce((n, c) => Math.max(n, c.n), 0)

type Geo = { cols: number; lo: number; hi: number }
const geo = (cols: number, isFloating = false): Geo => {
  const hi = Math.max(0, cols - CW - 1)
  return { cols, lo: isFloating ? 0 : Math.min(hi, Math.floor(cols * BAND_START)), hi }
}
const boxPx = (x: number) => Math.round(x * 2) // the box's left px
/** Left px of a thing `n` px wide held flush against the front arm's tip (the tip is at box + BODY_AT + 13 or box + BODY_AT - 2). */
const front = (box: number, dir: number, n: number) => (dir > 0 ? box + BODY_AT + 14 : box + BODY_AT - 2 - n)

// --- acts: clawd's steps, compiled into beats and moves -------------------------------------------------------------
const rep = (n: number, b: Beat[]): Beat[] => Array.from({ length: n }, () => b).flat()
const JUMP: Beat[] = [['tuck', 0, 0], ['stretch', 1, 1], ['stretch', 2, 1], ['stand', 2, 1], ['stand', 2, 1], ['stand', 1, 1], ['stand', 1, 1], ['tuck', 0, 0], ['stand', 0, 0]]
const BACKFLIP: Beat[] = [['tuck', 0, 0], ['tuck', 0, 0], ['stretch', 1, 0], ['stretch', 2, 0], ['tuck', 2, 0], ['flip', 2, 0], ['flip', 2, 0], ['flip', 2, 0], ['tuck', 2, 0], ['tuck', 1, 0], ['tuck', 0, 0], ['cheer', 0, 0], ['cheer', 0, 0], ['stand', 0, 0]]
const DANCE: Beat[] = rep(4, [['dance', 0, 0], ['dance', 1, 0], ['stand', 0, 0], ['cheer', 0, 0]])
const TRIP: Beat[] = [['stand', 0, 1], ['tuck', 0, 1], ['flat', 0, 0], ...rep(10, [['flat', 0, 0]] as Beat[]), ['tuck', 0, 0], ['stand', 0, 0]]
const SPRING: Beat[] = [['stretch', 1, 0], ['stretch', 2, 0], ['stand', 2, 0], ['stand', 1, 0], ['tuck', 0, 0], ['stand', 1, 0], ['stand', 0, 0], ['stand', 1, 0], ['stand', 0, 0]]
function hop(h: number): Beat[] {
  const peak = clamp(Math.ceil(h / 2), 1, MAX_LIFT)
  const up: Beat[] = [], down: Beat[] = []
  for (let l = 1; l <= peak; l++) up.push(['stretch', l, 0])
  for (let l = peak; l >= 1; l--) down.push(['stand', l, 0])
  return [['tuck', 0, 0], ...up, ...down, ['tuck', 0, 0], ['stand', 0, 0]]
}
const fx = (f: Extract<Op, { k: 'fx' }>['fx'], ch = '', color = WHITE, n = 0, emote: EmoteArt | null = null): Op => ({ k: 'fx', fx: f, ch, color, n, emote })
const beats = (b: Beat[]): Op => ({ k: 'beats', beats: b, i: 0 })
const hold = (s: number, pose = 'stand', lift = 0, over: Partial<Look> | null = null, look = false, gaze = 0): Op => ({ k: 'hold', ticks: ticks(s), i: 0, pose, lift, over, look, gaze })
const goto = (toF: number, speed = WALK, over: Partial<Look> | null = null): Op => ({ k: 'goto', toF, to: null, speed, over })
const gotoX = (x: number, speed = WALK): Op => ({ k: 'goto', toF: 0, to: x, speed, over: null })
function emit(w: World, p: Omit<Part, 'age'>): void {
  if (w.parts.length < MAX_PARTS) w.parts.push({ ...p, age: 0 })
}
const speedOf = (v: ActStep['speed'], dflt: number) => (v === 'run' ? RUN : v === 'walk' ? WALK : typeof v === 'number' ? clamp(v * WALK, WALK / 4, RUN) : dflt)

/** A step's arms / eyes / up fields as look overrides (clawd's Step intent; all of them show on this body). */
function overOf(s: ActStep): Partial<Look> | null {
  const o: Partial<Look> = {}
  if (ARM_NAMES.includes(s.arms as Arms)) o.arms = s.arms as Arms
  if (s.eyes === 'open' || s.eyes === 'closed' || s.eyes === 'wide') o.eyes = s.eyes
  if (s.up === true) o.up = true
  return Object.keys(o).length > 0 ? o : null
}

function opsOf(s: ActStep, depth = 0): Op[] {
  const over = overOf(s)
  const dir = s.dir === -1 || s.dir === 1 ? s.dir : Math.random() < 0.5 ? -1 : 1
  const face = fx('face', '', WHITE, dir)
  const gaze = typeof s.look === 'number' ? clamp(Math.round(s.look), -1, 1) : 0
  switch (s.do) {
    case 'idle': return [hold(s.dur ?? 2, 'stand', 0, over, false, gaze)]
    case 'wave': return [hold(s.dur ?? 1.5, 'wave', 0, over)]
    case 'look': return [hold(s.dur ?? 1.5, 'stand', 0, over, true, gaze)]
    case 'think': return [fx('mark', '?', WHITE, ticks(s.dur ?? 2)), hold(s.dur ?? 2, 'stand', 0, { up: true, ...over })]
    case 'wander': return [goto(s.to ?? Math.random(), speedOf(s.speed, WALK), over)]
    case 'run':
    case 'move': {
      const speed = speedOf(s.speed, s.do === 'run' ? RUN : WALK)
      return s.wrap ? [{ k: 'off', dir, phase: 0, back: s.to ?? -1 }] : [goto(s.to ?? Math.random(), speed, over)]
    }
    case 'hop': return Array.from({ length: s.n ?? 1 }, () => [beats(hop(s.height ?? 2)), ...(s.sparks ? [fx('sparks', '', GOLD, 4)] : [])]).flat()
    case 'jump': return [face, beats(JUMP)]
    case 'celebrate': return [beats(hop(2)), beats(hop(3)), fx('sparks', '', GOLD, 6), hold(1.2, 'wave')]
    case 'trip': return [beats(TRIP.slice(0, 3)), fx('mark', '*', GOLD, 12), beats(TRIP.slice(3))]
    case 'chase': return [{ k: 'chase', i: 0 }]
    case 'peek': return [{ k: 'off', dir, phase: 0, back: -1 }]
    case 'alert': return [fx('mark', '!', WHITE, 12), hold(0.4, 'stand', 0, { eyes: 'wide' }), beats(hop(1))]
    case 'pose': {
      const shape = SHAPE_NAMES.includes(s.shape as Shape) ? (s.shape as Shape) : undefined
      return [hold(s.dur ?? 1, 'stand', 0, { ...(shape ? { shape } : {}), ...(s.sit === true ? { sit: true } : {}), ...over }, false, gaze)]
    }
    case 'mark': return [fx('mark', s.glyph ?? '!', MARKS[s.glyph ?? '!'] ?? WHITE, 12)]
    case 'sparks': return [fx('sparks', '', GOLD, s.n ?? 4)]
    case 'emote': return s.worn ? [fx('emote', '', WHITE, ticks(s.dur ?? s.worn.dur), s.worn)] : []
    case 'play': return depth < 1 ? (s.inner ?? []).flatMap(x => opsOf(x, depth + 1)) : []
    // clawd-life's own tricks
    case 'backflip': return [beats(BACKFLIP)]
    case 'dance': return [beats(DANCE)]
    default: return []
  }
}
const IDLE_TRICKS = ['wave', 'hop', 'dance', 'backflip', 'wave', 'chase', 'chase']

// --- one tick of the world ---------------------------------------------------------------------------------------
const HELD = new Set(['testp', 'testf', 'debug', 'dizzy', 'fixed', 'done'])
const CUT = new Set([...HELD, 'ask', 'comp'])

// The idle show: plain idling, then fun scenes (2026-12-11: "mostly for the idle part, just fun to watch"),
// each once in a shuffled order before any repeats; on a festival day its act comes first. The work scenes are left
// to the work. Dozes off in bed after NAP_AFTER.
export const IDLE_SCENES = ['beach', 'moonwalk', 'duel', 'chai', 'cricket', 'football', 'basketball', 'tennis']
export const FUN = new Set([...IDLE_SCENES, 'fest'])
const SCENE_LENS: Record<string, number> = { beach: 22_000, moonwalk: 12_000, duel: 14_000, chai: 12_000, cricket: 16_000, football: 16_000, basketball: 16_000, tennis: 14_000, fest: 22_000 }
const FIRST_GAP = 12_000, SCENE_GAP = 3_000 // ms: a round without a festival is 12 + 122 + 8 x 3 = 158 s, before the nap at 180 s
const FEST_EVERY = 20 * 60_000 // a festival plays at most this often (2026-12-11: Hanukkah came on a lot), apart from its first time each day
function idleScene(w: World, now: number): string {
  if (w.showUntil === 0) { w.show = 'idle'; w.showUntil = now + FIRST_GAP }
  else if (now >= w.showUntil) {
    if (w.show !== 'idle') { w.show = 'idle'; w.showUntil = now + SCENE_GAP }
    else {
      if (w.bag.length === 0) {
        w.bag = IDLE_SCENES.map(s => [Math.random(), s] as const).sort((a, b) => a[0] - b[0]).map(x => x[1])
        const f = FESTS[season(now, w.force) ?? '']
        if (f) {
          const fresh = !w.said.includes(`${new Date(now).toDateString()}:${f.id}`)
          if (fresh) w.bag.push('fest') // popped first: the day's announcement
          else if (now - w.festAt >= FEST_EVERY) w.bag.splice(Math.floor(Math.random() * (w.bag.length + 1)), 0, 'fest')
        }
      }
      w.show = w.bag.pop() ?? 'idle'; w.showUntil = now + (SCENE_LENS[w.show] ?? 7_000)
    }
  }
  return w.show
}

function moodNow(w: World, now: number): string {
  if (w.t < w.singUntil) return 'think'
  if (w.t < w.forceUntil) return w.forceShow
  if (w.sleeping) return 'doze'
  if (w.until > now || w.mood === 'comp') { w.showUntil = 0; return w.mood }
  if (w.busy) { w.showUntil = 0; return w.resting || HELD.has(w.mood) ? 'think' : w.mood }
  if (now - w.lastActive >= NAP_AFTER) { w.sleeping = true; return 'doze' }
  return idleScene(w, now)
}

function burst(w: World, x: number, y: number, n: number, chars: string[], colors: string[]): void {
  for (let i = 0; i < n && w.parts.length < MAX_PARTS; i++) {
    const a = rnd(0, Math.PI * 2)
    emit(w, { x, y, vx: Math.cos(a) * rnd(0.3, 0.9), vy: Math.sin(a) * rnd(0.2, 0.5) - 0.3, g: 0.08, life: Math.round(rnd(6, 12)), ch: pick(chars), c: pick(colors) })
  }
}
const headX = (w: World) => w.x + (BODY_AT + 6) / 2

function runFx(w: World, g: Geo, op: Extract<Op, { k: 'fx' }>): void {
  if (op.fx === 'mark') w.mark = { ch: op.ch, c: op.color, until: w.t + Math.max(4, op.n) }
  if (op.fx === 'sparks') burst(w, headX(w), 1, op.n, ['✦', '*', '·'], [GOLD, WHITE])
  if (op.fx === 'hearts') burst(w, headX(w), 1, op.n, ['♥'], [PINK, RED])
  if (op.fx === 'confetti') for (let i = 0; i < op.n; i++) emit(w, { x: rnd(g.lo, g.cols - 1), y: 0, vx: rnd(-0.1, 0.1), vy: rnd(0.15, 0.35), g: 0, life: 14, ch: pick(['▪', '•', '*']), c: pick([RED, GOLD, GREEN, BLUE, PINK]) })
  if (op.fx === 'face') w.dir = op.n
  if (op.fx === 'emote' && op.emote) w.emote = { art: op.emote, from: w.t, until: w.t + op.n, dir: w.dir, x: w.x }
}

// --- the build ---------------------------------------------------------------------------------------------------
/** The pixels laid so far, in band px: next to the hammer, mirrored with the creature. */
function laidPx(w: World): Brick[] {
  return (PLANS[w.plan] ?? []).slice(0, w.laid).flat().map(b => ({ x: w.pileX + w.pileDir * b.x, y: GROUND - 6 + b.y, c: b.c }))
}

/** Plays the op at the head of the queue for one tick; false when there was none. */
function playOp(w: World, g: Geo): boolean {
  for (let guard = 0; guard < 12; guard++) {
    const op = w.ops[0]
    if (!op) return false
    if (op.k === 'fx') { runFx(w, g, op); w.ops.shift(); continue }
    if (op.k === 'beats') {
      const [pose, lift, fwd] = op.beats[op.i++] ?? ['stand', 0, 0]
      w.pose = pose; w.lift = lift; w.x = clamp(w.x + fwd * w.dir, g.lo, g.hi)
      if (w.x === g.lo || w.x === g.hi) w.dir = w.x === g.lo ? 1 : -1
      if (op.i >= op.beats.length) w.ops.shift()
      return true
    }
    if (op.k === 'hold') {
      w.pose = op.i % 30 === 15 && op.pose === 'stand' && !op.over?.eyes ? 'blink' : op.pose
      w.lift = op.lift; w.over = op.over; w.gaze = op.gaze
      if (op.look && op.i % 6 === 0) w.dir = -w.dir
      if (++op.i >= op.ticks) w.ops.shift()
      return true
    }
    if (op.k === 'goto') {
      op.to ??= Math.round(g.lo + op.toF * (g.hi - g.lo))
      const d = op.to - w.x
      if (Math.abs(d) < 1e-6) { w.x = op.to; w.ops.shift(); continue }
      w.dir = d > 0 ? 1 : -1
      const dx = Math.min(Math.abs(d), op.speed)
      w.x += w.dir * dx; w.walked += dx * 2
      if (Math.abs(op.to - w.x) < 1e-6) { w.x = op.to; w.ops.shift(); wrapAtEdge(w, g) }
      w.pose = 'stand'; w.over = op.over; w.lift = 0; w.gaze = 1
      w.gait = op.speed >= RUN ? 'run' : 'walk'
      return true
    }
    if (op.k === 'off') {
      w.dir = op.dir
      w.x += op.dir; w.walked += 2
      w.pose = 'stand'; w.lift = 0; w.gait = 'run'; w.gaze = 1
      if (op.phase === 0 && (op.dir > 0 ? w.x > g.cols : w.x < g.lo - CW)) { op.phase = 1; w.x = op.dir > 0 ? g.lo - CW : g.cols }
      else if (op.phase === 1) {
        const back = op.back >= 0 ? Math.round(g.lo + op.back * (g.hi - g.lo)) : op.dir > 0 ? g.lo + 2 : g.hi - 2
        if (op.dir > 0 ? w.x >= back : w.x <= back) { w.x = clamp(back, g.lo, g.hi); w.ops.shift() }
      }
      return true
    }
    if (op.k === 'chase') {
      if (!w.spark) w.spark = { x: clamp(headX(w) + w.dir * rnd(6, 14), g.lo + 2, g.cols - 2), y: 0, vx: rnd(-0.15, 0.15) }
      const d = w.spark.x - headX(w)
      if (Math.abs(d) < 1.5 || ++op.i > 120) {
        const caught = Math.abs(d) < 1.5
        w.ops.shift()
        w.ops.unshift(beats(hop(5)), fx('sparks', '', GOLD, caught ? 8 : 0))
        if (caught) w.spark = null
        continue
      }
      w.dir = d > 0 ? 1 : -1
      const nx = clamp(w.x + w.dir, g.lo, g.hi)
      w.walked += Math.abs(nx - w.x) * 2; w.x = nx
      w.pose = 'stand'; w.lift = 0; w.gait = 'run'; w.gaze = 1
      if (w.x === g.lo || w.x === g.hi) { w.ops.shift(); w.spark = null; continue }
      return true
    }
  }
  return false
}

// --- thinking: the head opens on a busy brain, or it sings famous equations (2026-12-11) ---------------------
const ACT_TICKS = 55 // each of the two lasts about 6.5 s
const BRAIN = '#F6A5C0', FOLD = '#C2517A'
export const EQUATIONS = ['E = mc²', 'e^iπ + 1 = 0', 'F = ma', 'a² + b² = c²', 'iħ ∂ψ/∂t = Ĥψ', '∇·E = ρ/ε₀', 'S = k ln W', 'P(A|B) = P(B|A)P(A)/P(B)', 'ΔxΔp ≥ ħ/2', 'G_μν = 8πG T_μν']
const thinkAct = (w: World): 'brain' | 'sing' => (w.t >= w.singUntil && Math.floor((w.t - w.thinkAt) / ACT_TICKS) % 2 === 0 && !w.skin ? 'brain' : 'sing')
/** The skull's lid swung back and the brain showing, a signal running through its folds. `left`, `top`: the body's. */
function drawBrain(cv: Canvas, left: number, top: number, facing: number, t: number): void {
  const at = (x: number, y: number, c: string) => cv.dot(facing >= 0 ? left + x : left + 11 - x, y, c)
  // it bulges out above the head, in the cell row of its own, so the eyes below keep their holes
  for (let x = 2; x <= 9; x++) at(x, top - 1, (x + Math.floor(t / 3)) % 3 === 0 ? FOLD : BRAIN)
  for (let x = 3; x <= 8; x++) at(x, top - 2, (x + 1 + Math.floor(t / 3)) % 3 === 0 ? FOLD : BRAIN)
  at(2 + (t % 8), top - 1, GOLD) // the signal
  for (const [x, y] of [[-2, 0], [-1, 0], [-1, 1], [0, 1]] as const) at(x, top - 2 + y, O) // the lid, hinged at the back
}
const BEAT = 6 // ticks: it sways and swaps its arms on each
// The singing face (2026-12-11): eyes shut as two black lines, and a black mouth that opens and shuts.
const MOUTH = [2, 1, 2, 0] // its height in px, one step per BEAT: wide, half, wide, a breath
/** The mouth: a hole in the body, before `encode`. `left`, `top`: the body's px. */
function drawMouth(cv: Canvas, left: number, top: number, t: number): void {
  const h = MOUTH[Math.floor(t / (BEAT / 2)) % MOUTH.length] ?? 0
  for (let y = 0; y < h; y++) for (const x of [5, 6]) { const row = cv.px[top + (h === 2 ? 1 : 2) + y]; if (row) row[left + x] = null }
}
/** The eyes: a line character on the body (a pixel is too tall to make one), after `encode`. */
function drawShutEyes(cv: Canvas, left: number, top: number, bg = O): void {
  const mid = Math.floor((left + 5) / 2), r = cv.cells[Math.floor((top + 1) / 2)]
  for (const x of [mid - 2, mid + 2]) if (r && x >= cv.g.lo && x < cv.g.cols) r[x] = { ch: '━', c: '#000000', bg }
}
/** Singing, not talking (2026-12-11): the face is `drawMouth` and `drawShutEyes`; here the
 *  equation beside it (on the side with more room) lighting up like karaoke lyrics. Closed eyes, arms and sway: in `draw`. */
function drawSong(cv: Canvas, w: World, g: Geo, t: number): void {
  const eq = [...(EQUATIONS[(w.thinkN * 3 + Math.floor(t / 27)) % EQUATIONS.length] ?? '')]
  const roomL = w.x - g.lo, roomR = g.cols - (w.x + CW)
  const fits = Math.max(roomL, roomR) > eq.length
  // beside it; one too long for either side goes above its head, where the body does not hide it
  const x = !fits ? w.x + Math.round((CW - eq.length) / 2) : roomL >= roomR ? w.x - eq.length - 1 : w.x + CW + 1
  const sung = Math.ceil(((t % 27) / 20) * eq.length) // letters sung so far of this line
  const from = Math.max(g.lo, Math.min(g.cols - eq.length, x))
  eq.forEach((ch, i) => { if (ch !== ' ') cv.put(from + i, fits ? 1 : 0, ch, i < sung ? GOLD : DIM) })
}

/** What the creature does between acts, by mood (crab-buddy's scenes, moved the clawd way). */
function ambient(w: World, g: Geo, m: string): void {
  w.lift = 0
  w.pose = w.t % 35 < 2 ? 'blink' : 'stand'
  const due = w.t >= w.nextAt
  const later = (lo: number, hi: number) => { w.nextAt = w.t + Math.round(rnd(lo, hi)) }
  switch (m) {
    case 'build':
      // stands still and hammers where the build started; knocked off its spot (a trip, a hop): run back, then keep hammering
      if (w.buildX > g.hi || w.buildX < g.lo) { startBuild(w, g); return } // the window was resized: a new spot
      if (w.buildX >= 0 && w.x !== w.buildX) { w.ops.push(gotoX(w.buildX, RUN)); return }
      w.dir = w.pileDir; w.gaze = 1
      w.laid = Math.min(PLANS[w.plan]?.length ?? 0, w.laid + 2) // two bricks a tick: a build takes under 3 s
      if (w.t % 6 === 3) emit(w, { x: w.dir < 0 ? w.x - 3 : w.x + CW + 2, y: 3, vx: 0.2 * w.dir, vy: -0.25, g: 0.1, life: 4, ch: '·', c: WHITE })
      return
    case 'think':
      // a short walk to a new spot, then stands for the show: brain, then song (drawn in `draw`)
      if ((w.t - w.thinkAt) % ACT_TICKS === 0) {
        // 6 to 10 cells, towards whichever side has more room: about 3 s of walking
        const to = w.x + (w.x - g.lo > g.hi - w.x ? -1 : 1) * Math.round(rnd(6, 10))
        w.ops.push(gotoX(clamp(Math.round(to), g.lo, g.hi), WALK))
      }
      if (thinkAct(w) === 'sing' && w.t % 3 === 0) {
        // notes float out to both sides in turn
        const side = w.t % 6 === 0 ? -1 : 1
        emit(w, { x: w.x + (side < 0 ? 1 : CW - 2), y: rnd(0.6, 2), vx: side * rnd(0.15, 0.4), vy: -rnd(0.05, 0.15), g: 0, life: 12, ch: pick(['♪', '♫', '♬']), c: pick([GOLD, PINK, BLUE, GREEN]) })
      }
      if (thinkAct(w) === 'brain' && w.t % 5 === 0) emit(w, { x: w.x + pick([0, 1, CW - 2, CW - 1]), y: rnd(0, 1.4), vx: 0, vy: -0.05, g: 0, life: 5, ch: pick(['✦', '·', '✧']), c: pick([GOLD, WHITE, SWEAT]) })
      return
    case 'read':
      // clawd-life: it paces while Claude works
      w.gaze = 1 // looks through the magnifier
      if (due) { later(20, 60); w.ops.push(goto(Math.random(), WALK / 1.5)) }
      return
    case 'doze':
      w.pose = 'sleep'
      return
    case 'comp':
      w.pose = 'flat'
      return
    case 'ask':
      w.pose = Math.floor(w.t / 4) % 4 === 0 ? 'wave' : 'stand'
      w.over = { up: true }
      return
    case 'test':
      // paces with its flask
      if (due) { later(20, 45); w.ops.push(goto(Math.random(), WALK / 1.5)) }
      return
    case 'sub':
      if (due) { later(60, 120); w.ops.push(hold(1.5, 'wave')) }
      return
    case 'idle':
    case 'night':
      if (due) {
        later(25, 55)
        const r = Math.random()
        if (r < 0.85) w.ops.push(goto(Math.random() < 0.4 ? Math.round(Math.random()) : Math.random())) // often right to an edge
        else w.ops.push(...opsOf({ do: pick(IDLE_TRICKS) }))
      }
      return
    case 'web':
      w.dir = w.x - g.lo > g.hi - w.x ? -1 : 1 // the globe in front, on the side with room (it was cut off at the edge)
      return
    default:
      if (FUN.has(m)) funTick(w, g, m)
      return
  }
}

// --- fun scenes (2026-12-11): beach, moonwalk, sword duel, chai, cricket; the bed; festival acts --------------
const SAND = '#D9B36C', SEA = '#2F6FB5', FOAM = '#DDEFFF', RIVAL = '#7FA7D9', SAFFRON = '#FF9933', INGREEN = '#138808'
const NAVY = '#24407F', FLAME = '#FF8C1A', CLAY = '#A0522D', LEAF = '#4CAF50', PURPLE = '#9B6BD3', MARIGOLD = '#FF9F1C'
const BLANKET = '#5B7BD5', GHOST = '#E8E8F0', PUMPKIN = '#FF7518', GLOW = '#FFE7A3', BRASS = '#D4A017', MOONLIGHT = '#F5EFC8'
const SKY = [RED, GOLD, GREEN, BLUE, PINK, WHITE, PURPLE]
const UMBRELLA = sp({ r: RED, w: WHITE }, '..rrwwrrwwrr..', 'rrwwrrwwrrwwrr')
const SWORD = sp({ h: GOLD, w: WHITE }, 'hwwwww')
const SWORD_UP = sp({ h: GOLD, w: WHITE }, '....w', '...w.', '..w..', '.w...', 'h....')
const CHAI = sp({ g: GLASS, c: '#C68B59' }, 'gccg', 'gccg')
const BAT = sp({ t: TAN, b: BROWN }, 'tt', 'tt', 'tt', '.b')
const BAT_SWING = sp({ t: TAN, b: BROWN }, 'bttttt')
const STUMPS = sp({ w: WHITE }, 'w.w.w', 'w.w.w', 'w.w.w', 'w.w.w')
const STUMPS_DOWN = sp({ w: WHITE }, '.....', '.....', 'w..w.', '.ww.w')
const FEDORA = sp({ w: WHITE }, '...wwwwww...', 'wwwwwwwwwwww')
const RACKET = sp({ s: WHITE, h: BROWN }, '.ss.', 's..s', '.ss.', '.h..')
const BBALL = '#E8762B', TBALL = '#D7F25C', RIM = '#FF6A00'
// a 6 x 5 globe whose land (g) scrolls round as it spins; the corners stay empty
const LAND = ['ggbbbbgb', 'bgggbbbb', 'bbgbbggb', 'bbbbbgbb', 'bgbbbbbb']
const GLOBE = Array.from({ length: 8 }, (_, k) => sp({ b: BLUE, g: GREEN }, ...LAND.map((r, y) => [...(r.slice(k) + r.slice(0, k)).slice(0, 6)].map((ch, x) => ((y === 0 || y === 4) && (x === 0 || x === 5) ? '.' : ch)).join(''))))
const SPORT_TEXT = ['', 'GOAL!', 'so close', 'SWISH +2', 'clank', '15-0', '30-0', '30-15', '40-15', 'GAME']
const NIGHTCAP = sp({ b: SNOOZE, w: WHITE }, '..bbbbbbbb.w', '.wwwwwwwwww.')
// festival things
const DIYA = sp({ f: GOLD, c: CLAY }, '.f.', 'ccc')
const DIYA_OUT = sp({ c: CLAY }, '...', 'ccc')
const CANDLE = sp({ f: GOLD, w: WHITE }, 'f', 'w', 'w')
const FULLMOON = sp({ m: MOONLIGHT }, '.mm.', 'mmmm', 'mmmm', '.mm.')
const LANTERN = sp({ y: GOLD, l: GLOW }, '.yy.', 'ylly', 'ylly', '.yy.')
const RED_LANTERN = sp({ y: GOLD, r: RED }, '.yy.', 'rrrr', 'rrrr', '.yy.')
const HELD_LANTERN = sp({ y: GOLD, l: GLOW }, 'll', 'll', 'y.')
const SIEVE = sp({ g: G }, 'gggg', 'g..g', 'gggg')
const DHOL = sp({ b: BROWN, y: GOLD }, 'byyb', 'bbbb', 'byyb')
const STICK = sp({ y: GOLD, r: RED }, '..r', '.y.', 'y..')
const GUN = sp({ b: '#46A0FF', w: WHITE }, 'bbbw', 'b...')
const BOW = sp({ b: BROWN, w: DIM }, '.b', 'wb', 'wb', 'b.')
const SOOP = sp({ y: GOLD, r: RED }, 'rryy', 'yyyy')
const HEART_BALLOON = sp({ r: RED, g: DIM }, 'rr.rr', 'rrrrr', '.rrr.', '..r..', '..g..', '..g..')
const LOTUS = sp({ p: PINK, g: LEAF }, 'pp.pppp.pp', '.gggggggg.')
const EFFIGY = sp({ g: GOLD, t: TAN, r: RED, b: BROWN }, 'gggggg', 'tttttt', '.rrrr.', 'rrrrrr', '.rrrr.', '.b..b.', '.b..b.')
const RATH = sp({ r: RED, y: GOLD, b: BROWN, g: G }, '.....rr.....', '...rryyrr...', '.yyrryyrryy.', '.b........b.', 'bbbbbbbbbbbb', '.gg.....gg..', 'g..g...g..g.')
const POT = sp({ c: CLAY }, '.cccc.', 'cccccc', 'cccccc', '.cccc.')
const POT_HANG = sp({ c: CLAY, w: WHITE }, '.ww.', 'cccc')
const PUMPKIN_S = sp({ o: PUMPKIN, g: LEAF, y: GOLD }, '..g...', '.oooo.', 'oyooyo', '.oyyo.')
const TREE = sp({ g: '#1F8A4C', y: GOLD, r: RED, b: BROWN }, '...y...', '..ggg..', '..grg..', '.ggggg.', '.gggrg.', 'ggggggg', '...b...')
const PIE = sp({ t: TAN, b: BROWN }, '.tttt.', 'bbbbbb')
const APPLE_HONEY = sp({ r: RED, g: LEAF, y: GOLD }, '.g...', 'rr.yy', 'rr.yy')
const POT_GOLD = sp({ k: '#4A4A52', y: GOLD }, '.yyyy.', 'kkkkkk', '.kkkk.')
const MOONCAKE = sp({ t: TAN }, '.tt.', 'tttt')
const FISHBOWL = sp({ l: GLASS }, '.llll.', 'l....l', '.llll.')
const SABZEH = sp({ g: LEAF, r: RED }, 'g.g.', 'gggg', 'rrrr')
const EARS = sp({ w: WHITE, p: PINK }, '..wp....pw..', '..ww....ww..')
const FEATHERS = sp({ p: PINK, y: GOLD, g: LEAF, b: BLUE }, 'ppyyggbbppyy', 'pyygbbppyygg')
const TOPHAT = sp({ g: '#1E9E4A' }, '...gggggg...', 'gggggggggggg')

const elOf = (w: World) => w.t - Math.max(w.sceneAt, w.sayUntil)
/** True when the creature stands at `x`; otherwise it sets off there. */
function atSpot(w: World, x = w.spot, speed = WALK): boolean {
  if (Math.abs(w.x - x) < 1e-6) return true
  if (!w.ops.length) w.ops.push(gotoX(x, speed))
  return false
}
function fireworks(w: World, el: number, x0: number, x1: number, every = 18): void {
  const p = el % every
  if (p === 0) { w.sv.rx = rnd(x0, x1); emit(w, { x: w.sv.rx, y: 3.4, vx: 0, vy: -0.5, g: 0, life: 6, ch: '│', c: DIM }) }
  if (p === 6) {
    const c = pick(SKY)
    for (let i = 0; i < 10 && w.parts.length < MAX_PARTS; i++) {
      const a = (i / 10) * Math.PI * 2
      emit(w, { x: w.sv.rx ?? x0, y: 0.6, vx: Math.cos(a) * 0.7, vy: Math.sin(a) * 0.35, g: 0.03, life: 7, ch: pick(['✦', '*', '·']), c })
    }
  }
}
const fall = (w: World, g: Geo, chars: string[], colors: string[], x0 = g.lo, x1 = g.cols - 1) =>
  emit(w, { x: rnd(x0, x1), y: 0, vx: rnd(-0.05, 0.05), vy: rnd(0.08, 0.14), g: 0, life: 34, ch: pick(chars), c: pick(colors) })
/** Text on top that gives way to pixels (the creature, hats, props). */
function sayLine(cv: Canvas, x: number, y: number, s: string, c: string): void {
  [...s].forEach((ch, i) => {
    const X = x + i, row = cv.cells[y], cell = row?.[X]
    if (cell && QUAD.includes(cell.ch) && cell.ch !== ' ') return // a pixel stays
    if (ch !== ' ') cv.put(X, y, ch, c)
    else if (row && cell && X >= cv.g.lo) row[X] = null // a space clears a glyph (a light, a particle) between words
  })
}
const zoneOf = (g: Geo) => g.lo * 2 + 2 // the festival props' left px

/** A festival act: its props stand at the band's left (`w` cells); the creature stands right of them, facing them. */
type FestCtx = { cv: Canvas; w: World; g: Geo; t: number; el: number; f: FestDef; live: boolean; Z: number; now: number; out: BodyOut | null }
type FestAct = {
  w: number
  roams?: boolean // moves on its own (no fixed spot)
  start?: (w: World, g: Geo, f: FestDef) => void
  tick?: (w: World, g: Geo, el: number, f: FestDef) => void // when the creature is free (no moves queued)
  every?: (w: World, g: Geo, el: number, f: FestDef) => void // every tick of the scene
  back?: (c: FestCtx) => void
  front?: (c: FestCtx) => void
  glyphs?: (c: FestCtx) => void
  tool?: (w: World, el: number, f: FestDef) => Sprite | null
  hat?: (f: FestDef) => Sprite | null
  partner?: (w: World, el: number, f: FestDef) => { color: string; tool: Sprite | null; lift: number }
}
const bowEvery = (w: World, el: number, n: number) => { w.pose = el % n >= n - 8 ? 'tuck' : 'stand' }
const danceTick = (w: World, el: number) => {
  w.pose = (['dance', 'cheer', 'dance', 'stand'] as const)[Math.floor(el / 4) % 4] ?? 'stand'
  if (el % 6 === 0) emit(w, { x: w.x + pick([1, CW - 2]), y: rnd(0.5, 1.5), vx: rnd(-0.3, 0.3), vy: -0.08, g: 0, life: 10, ch: pick(['♪', '♫']), c: pick([GOLD, PINK, BLUE]) })
}
const N_LAMPS = 6

export const FEST_ACTS: Record<string, FestAct> = {
  flag: {
    w: 7,
    tick: (w, _g, el) => { w.pose = el % 40 < 24 ? 'wave' : 'stand' },
    every: (w, g, el, f) => {
      if (f.v === 'us') fireworks(w, el, g.lo + 1, g.lo + 12, 22)
      else if (el % 9 === 0) emit(w, { x: g.lo + 2 + rnd(0, 4), y: 2, vx: rnd(-0.1, 0.1), vy: -0.15, g: 0, life: 10, ch: '✦', c: pick(f.v === 'saffron' ? [SAFFRON, GOLD] : [SAFFRON, WHITE, INGREEN]) })
    },
    back: ({ cv, Z, t, f }) => {
      const P = Z + 1
      for (let y = 0; y <= 6; y++) cv.dot(P, y, G)
      const rows = f.v === 'us' ? ['bbbrrrrr', 'bbbwwwww', 'rrrrrrrr'] : f.v === 'saffron' ? ['ssssssss', 'sssss...', 'ss......'] : ['ssssssss', 'wwwwwwww', 'gggggggg']
      const pal: Record<string, string> = { s: SAFFRON, w: WHITE, g: INGREEN, b: NAVY, r: RED }
      const flutter = Math.floor(t / 5) % 2
      rows.forEach((r, y) => [...r].forEach((ch, x) => { const c = pal[ch]; if (c && !(flutter && x === 7 && y !== 1)) cv.dot(P + 1 + x, y, c) }))
    },
  },
  tribute: {
    w: 6,
    tick: (w, _g, el, f) => {
      if (f.v === 'charkha') { w.pose = 'sit'; return }
      bowEvery(w, el, 50)
      if (f.v === 'quiet') w.over = { eyes: 'closed' }
    },
    back: ({ cv, Z, t, f }) => {
      if (f.v === 'quiet') { cv.sprite(CANDLE, Z + 6, 4); if (t % 6 < 3) cv.dot(Z + 6, 4, FLAME) }
      else cv.sprite(t % 6 < 3 ? DIYA : sp({ f: FLAME, c: CLAY }, '.f.', 'ccc'), Z + 6, 5)
    },
    glyphs: ({ cv, g, t, f }) => {
      const n = 7
      if (f.v === 'garland' || f.v === 'toran') for (let i = 0; i < n; i++) cv.glyph(g.lo + 1 + i, 0, f.v === 'toran' && i % 2 ? '▼' : '✿', f.v === 'toran' && i % 2 ? LEAF : i % 2 ? GOLD : MARIGOLD)
      if (f.v === 'charkha') { cv.glyph(g.lo + 2, 2, ['◐', '◓', '◑', '◒'][Math.floor(t / 2) % 4] ?? '◐', WHITE); cv.glyph(g.lo + 3, 2, '─', DIM) }
    },
  },
  kite: {
    w: 10,
    tick: (w, _g, el) => { w.pose = el % 40 >= 36 ? 'cheer' : 'stand'; w.over = { arms: 'up', up: true } },
    back: ({ cv, Z, t, f }) => {
      const c = f.v === 'yellow' ? GOLD : RED
      const kx = Z + 6 + Math.round(2 * Math.sin(t / 7)), ky = t % 16 < 8 ? 0 : 1
      cv.sprite(sp({ k: c, y: GOLD }, '.kk.', 'kkkk', '.kk.'), kx, ky)
    },
    glyphs: ({ cv, g, t, w }) => {
      const kc = Math.floor((zoneOf(g) + 10 + Math.round(2 * Math.sin(t / 7))) / 2), hc = Math.floor(headX(w)) - 4
      for (let x = kc; x < hc; x++) cv.glyph(x, x < (kc + hc) / 2 ? 1 : 2, x === Math.floor((kc + hc) / 2) ? '╲' : '─', DIM)
      for (let k = 0; k < 3; k++) cv.glyph(g.lo + ((Math.floor(t / 9) + k * 11) % Math.max(1, g.cols - g.lo)), 0, '◆', [PINK, BLUE, GREEN][k] ?? PINK)
    },
  },
  pot: {
    w: 8,
    tick: (w, _g, el) => { w.pose = el % 60 >= 30 ? (el % 8 < 4 ? 'cheer' : 'stand') : 'stand' },
    every: (w, g, el) => {
      if (el % 60 === 30) w.mark = { ch: '!', c: WHITE, until: w.t + 10 }
      if (el % 60 >= 30 && el % 3 === 0) emit(w, { x: g.lo + 4 + rnd(-1.5, 1.5), y: 0.8, vx: rnd(-0.2, 0.2), vy: -0.05, g: 0.05, life: 8, ch: '°', c: WHITE })
    },
    back: ({ cv, Z, t, el, live }) => {
      for (let y = 0; y <= 6; y++) cv.dot(Z, y, LEAF) // sugarcane
      cv.dot(Z + 1, 0, LEAF)
      const X = Z + 4
      cv.sprite(POT, X, 2)
      const boil = !live || el % 60 >= 30
      if (boil) { for (let x = 1; x <= 4; x++) cv.dot(X + x, 1, WHITE); cv.dot(X, 2, WHITE); cv.dot(X + 5, 3, WHITE) }
      for (let x = 0; x < 6; x += 2) cv.dot(X + x + (t % 4 < 2 ? 0 : 1), 6, t % 3 ? FLAME : RED)
    },
  },
  colours: {
    w: 4,
    tick: (w, _g, el) => { w.pose = el % 14 < 3 ? 'dance' : 'stand' },
    every: (w, g, el) => {
      const HOLI = [PINK, GREEN, GOLD, BLUE, PURPLE, '#FF4FA0']
      if (el % 14 === 1) { w.sv.n = (w.sv.n ?? 0) + 1; burst(w, w.x - 1, 2, 9, ['•', '*', '▪'], HOLI) }
      if (el % 20 === 10) for (let i = 0; i < 6; i++) emit(w, { x: g.lo, y: rnd(1, 3), vx: rnd(0.6, 1.0), vy: rnd(-0.2, 0.1), g: 0.02, life: 12, ch: pick(['•', '*']), c: pick(HOLI) })
    },
    front: ({ cv, w, out, live }) => {
      if (!out) return
      const spots: [number, number, string][] = [[2, 0, PINK], [7, 2, GREEN], [10, 1, GOLD], [4, 3, BLUE], [9, 3, PURPLE], [1, 2, PINK]]
      spots.slice(0, live ? Math.min(6, w.sv.n ?? 0) : 3).forEach(([x, y, c]) => cv.dot(out.left + x, out.top + y, c))
    },
  },
  meditate: {
    w: 6,
    tick: (w, _g, el) => { w.pose = 'sit'; w.over = { eyes: 'closed', arms: 'down' }; w.lift = [1, 1, 2, 2][Math.floor(el / 8) % 4] ?? 1 },
    every: (w, _g, el) => { if (el % 7 === 0) emit(w, { x: w.x + rnd(1, CW - 1), y: 2, vx: 0, vy: -0.1, g: 0, life: 12, ch: '✧', c: GOLD }) },
    back: ({ cv, Z, w, f, live }) => {
      cv.sprite(f.v === 'night' ? MOON : FULLMOON, Z, 0)
      if (live && f.v === 'lotus') cv.sprite(LOTUS, boxPx(w.x) + BODY_AT + 1, 6)
    },
    glyphs: ({ cv, g, f, t }) => { if (f.v === 'night') for (const x of [3, 5, 8]) cv.glyph(g.lo + x, x % 2, t % 10 < 5 ? '·' : '✦', WHITE) },
  },
  pookalam: {
    w: 12,
    // upright in its mundu, reaching down to drop petals (the bow squashed it flat and hid the mundu)
    tick: (w, _g, el) => { w.pose = 'stand'; if (el % 12 < 4) w.over = { arms: 'down', eyes: 'down' } },
    every: (w, _g, el) => { if (el % 12 === 2) emit(w, { x: w.x - 1, y: 2.5, vx: -0.2, vy: 0.05, g: 0.02, life: 7, ch: '•', c: pick([RED, GOLD, MARIGOLD, PURPLE]) }) },
    back: ({ cv, Z, el, t, live }) => {
      // the pookalam seen at a slant: rings of flowers on the ground, wider toward you, laid from the centre out
      const RINGS = [RED, GOLD, MARIGOLD, WHITE, PURPLE, GREEN]
      const n = live ? Math.min(6, Math.floor(el / 8) + 2) : 6
      const c = Z + 13 // centre px; an ellipse lying on the ground, its widest row in the middle
      for (const [y, hw] of [[5, 6], [6, 9], [7, 7]] as const) for (let dx = -hw; dx < hw; dx++) {
        const d = Math.hypot((dx + 0.5) / 9, (y - 6) / 1.6)
        const ring = Math.min(5, Math.floor(d * 6))
        if (ring < n) cv.dot(c + dx, y, RINGS[ring] ?? RED)
      }
      // a nilavilakku at the far left: wide foot, stem, a dish on top with three wicks burning
      const L = Z + 1
      for (let x = L - 1; x <= L + 3; x++) cv.dot(x, 6, BRASS)
      for (let y = 2; y <= 5; y++) cv.dot(L + 1, y, BRASS)
      for (let x = L - 1; x <= L + 3; x++) cv.dot(x, 1, BRASS)
      for (const k of [-1, 1, 3]) cv.dot(L + k, 0, (t + k) % 6 < 3 ? GOLD : FLAME)
    },
  },
  konna: {
    w: 9,
    tick: (w, _g, el) => { const p = el % 80; w.pose = p < 20 ? 'stand' : p % 10 < 4 ? 'cheer' : 'stand'; if (p < 20) w.over = { eyes: 'closed' } },
    every: (w, g, el) => {
      if (el % 4 === 0) fall(w, g, ['•', '·'], [GOLD, '#FFE066'], g.lo, g.lo + 9)
      if (el % 80 >= 20 && el % 16 === 0) burst(w, g.lo + rnd(2, 8), 3, 6, ['✶', '*'], [RED, GOLD, WHITE]) // Vishu crackers
    },
    back: ({ cv, Z, t }) => {
      for (let x = 0; x < 16; x++) { cv.dot(Z + x, 0, LEAF); if (x % 3 === 0) for (let y = 1; y <= 1 + ((x / 3) % 2); y++) cv.dot(Z + x, y, GOLD) }
      const L = Z + 3 // nilavilakku
      for (let y = 3; y <= 6; y++) cv.dot(L, y, BRASS)
      cv.dot(L - 1, 6, BRASS); cv.dot(L + 1, 6, BRASS); cv.dot(L, 2, t % 6 < 3 ? GOLD : FLAME)
      cv.sprite(sp({ y: BRASS, g: LEAF, o: MARIGOLD }, '.gyo.', 'yyyyy'), Z + 9, 5) // the uruli with the kani
    },
  },
  marigold: {
    w: 10,
    tick: (w, _g, el) => { w.pose = el % 60 < 30 ? 'stand' : 'sit' },
    every: (w, g, el) => { if (el % 5 === 0) fall(w, g, ['•'], [MARIGOLD, GOLD], g.lo, g.lo + 10) },
    back: ({ cv, Z, t }) => { for (const x of [2, 8, 14]) { cv.sprite(CANDLE, Z + x, 4); if ((t + x) % 6 < 3) cv.dot(Z + x, 4, FLAME) } },
    glyphs: ({ cv, g }) => { for (let i = 0; i < 9; i++) { cv.glyph(g.lo + 1 + i, 0, '▼', [PINK, GOLD, BLUE, LEAF, PURPLE][i % 5] ?? PINK); cv.glyph(g.lo + 1 + i, 3, '✿', MARIGOLD) } },
  },
  dance: {
    w: 6,
    start: (w, g, f) => { if (f.v === 'dandiya' && g.hi >= g.lo + 14) { w.rival = g.lo + 1; w.spot = g.lo + 14 } },
    tick: (w, _g, el, f) => { if (f.v === 'dhol' || f.v === 'modak') { w.pose = 'stand'; w.lift = Math.floor(el / 4) % 2 } else danceTick(w, el) },
    every: (w, g, el, f) => {
      if (f.v === 'dhol' || f.v === 'modak') { if (el % 4 === 0) emit(w, { x: w.x - 1, y: 1.5, vx: -0.2, vy: -0.1, g: 0, life: 8, ch: pick(['♪', '♫']), c: pick([GOLD, PINK]) }) }
      if (f.v === 'dandiya' && w.rival !== UNPLACED && el % 6 === 3) burst(w, (w.rival + CW + w.x) / 2, 2, 3, ['✦', '*'], [GOLD, WHITE])
      if (f.v === 'feathers' && el % 6 === 0) runFx(w, g, fx('confetti', '', WHITE, 2) as Extract<Op, { k: 'fx' }>)
      if (f.v === 'lion' && el % 40 < 16 && el % 3 === 0) burst(w, g.lo + 8, 3, 3, ['✶', '*'], [RED, GOLD])
    },
    tool: (_w, _el, f) => (f.v === 'dhol' || f.v === 'modak' ? DHOL : f.v === 'dandiya' ? STICK : null),
    hat: f => (f.v === 'feathers' ? FEATHERS : null),
    partner: (_w, el) => ({ color: PINK, tool: STICK, lift: Math.floor((el + 2) / 4) % 2 }),
    back: ({ cv, Z, f }) => {
      if (f.v === 'modak') cv.sprite(sp({ w: WHITE, y: BRASS }, '.w.w.w.', 'wwwwwww', 'yyyyyyy'), Z + 2, 4)
      if (f.v === 'lion') { cv.sprite(RED_LANTERN, Z + 2, 0); cv.sprite(RED_LANTERN, Z + 10, 0) }
    },
  },
  rath: {
    w: 0, roams: true,
    tick: (w, g, el) => {
      const start = Math.max(g.lo, g.hi - 8)
      if (!w.sv.ready) { if (atSpot(w, start)) w.sv.ready = 1; return }
      w.dir = -1
      if (w.x > g.lo + 1) { w.x -= WALK / 3; w.walked += (WALK / 3) * 2; w.gait = 'walk' } else w.pose = el % 8 < 4 ? 'cheer' : 'stand'
    },
    every: (w, g, el) => { if (el % 5 === 0) fall(w, g, ['•'], [MARIGOLD, RED, GOLD]) },
    back: ({ cv, w, live }) => { if (live && w.sv.ready) cv.sprite(RATH, boxPx(w.x) + 22, 0) },
    glyphs: ({ cv, w, live }) => { if (live && w.sv.ready) for (let x = Math.ceil(w.x + 8.5); x <= w.x + 10.5; x++) cv.glyph(x, 2, '─', TAN) },
  },
  rakhi: {
    w: 6,
    tick: (w, _g, el) => { w.pose = el > 40 && el % 20 < 8 ? 'wave' : 'stand' },
    every: (w, _g, el) => {
      if (el === 30) burst(w, w.x - 1, 2, 6, ['✦', '*'], [GOLD, RED])
      if (el > 40 && el % 6 === 0) emit(w, { x: w.x - 2 + rnd(-2, 2), y: 1.5, vx: 0, vy: -0.12, g: 0, life: 8, ch: '♥', c: pick([PINK, RED]) })
    },
    back: ({ cv, w, g, el, t, live }) => {
      if (!live) return
      const sx = Math.min(w.x - 5, g.lo + (el / 25) * Math.max(0, w.x - 5 - g.lo))
      drawBody(cv, { cx: boxPx(sx) + 5, y: 0, facing: 1, look: L0, gait: el < 25 ? 'walk' : 'none', walked: el / 1.5, gaze: 1, t, color: PINK, isMini: true, tool: null })
      if (el > 45) cv.sprite(sp({ r: RED, y: GOLD }, 'ryyr', 'rrrr'), boxPx(sx) + 1, 5)
    },
    front: ({ cv, el, out, live }) => { if (out && (!live || el > 30)) cv.dot(out.left - 2, out.top + 2, GOLD) },
  },
  dahi: {
    w: 0, roams: true,
    start: (w, g) => { w.spot = clamp(g.lo + 10, g.lo, g.hi) },
    tick: (w, _g, el) => {
      const p = el % 90
      if (p < 60 && !atSpot(w)) return
      w.dir = -1
      if (p === 5 || p === 20) w.ops.push(beats(hop(2)))
      if (p === 35) w.ops.push(beats(JUMP))
      if (p === 70) w.ops.push(gotoX(w.spot, WALK))
    },
    every: (w, _g, el) => {
      const p = el % 90
      if (p === 0) w.sv.broken = 0
      if (p === 39 && !w.sv.broken) { w.sv.broken = 1; burst(w, headX(w), 0.5, 10, ['•', '·'], [WHITE, WHITE, CLAY]); w.mark = { ch: '✓', c: GREEN, until: w.t + 20 } }
    },
    back: ({ cv, w, live }) => { if (live && !w.sv.broken) cv.sprite(POT_HANG, boxPx(w.spot - 5) + BODY_AT + 4, 0) },
  },
  archery: {
    w: 6,
    every: (w, g, el) => {
      const p = el % 70, ex = g.lo + 3
      if (p === 20) emit(w, { x: w.x - 1, y: 2, vx: -(w.x - 1 - ex) / 10, vy: 0, g: 0, life: 10, ch: '←', c: GOLD })
      if (p >= 30 && p < 55 && p % 2 === 0) emit(w, { x: ex + rnd(-1.5, 1.5), y: rnd(1, 3), vx: 0, vy: -0.2, g: 0, life: 5, ch: pick(['▲', '*', '^']), c: pick([RED, FLAME, GOLD]) })
      if (p >= 55) fireworks(w, p - 55, g.lo + 1, g.lo + 6, 15)
    },
    tick: (w, _g, el) => { const p = el % 70; w.pose = p >= 30 && p < 40 ? 'cheer' : 'stand' },
    tool: () => BOW,
    back: ({ cv, Z, el, live }) => {
      const p = el % 70
      if (live && p >= 55) return
      const sink = live && p >= 30 ? Math.floor((p - 30) / 3) : 0
      cv.sprite(EFFIGY, Z + 2, sink)
    },
  },
  lantern: {
    w: 7,
    tick: (w, _g, el, f) => { w.pose = 'stand'; w.over = { up: el % 40 < 20 }; if (f.v === 'eid' && el % 30 >= 24) w.pose = 'cheer' },
    every: (w, _g, el, f) => { if (f.v === 'eid' && el % 8 === 0) emit(w, { x: w.x + rnd(0, CW), y: 1, vx: 0, vy: -0.1, g: 0, life: 8, ch: pick(['✦', '♥']), c: pick([GOLD, PINK]) }) },
    tool: (_w, _el, f) => (f.v === 'sieve' ? SIEVE : HELD_LANTERN),
    back: ({ cv, Z, f }) => {
      const full = f.v === 'full' || f.v === 'sieve'
      cv.sprite(full ? FULLMOON : MOON, Z, 0)
      cv.sprite(f.v === 'green' ? sp({ y: GOLD, l: '#7CD992' }, '.yy.', 'ylly', 'ylly', '.yy.') : LANTERN, Z + 8, 0)
      if (f.v === 'full') cv.sprite(MOONCAKE, Z + 6, 5)
    },
    glyphs: ({ cv, g, t, f }) => { if (f.v !== 'full' && f.v !== 'sieve') cv.glyph(g.lo + 3, 0, t % 10 < 5 ? '✦' : '✧', GOLD) },
  },
  lamps: {
    w: N_LAMPS * 3 + 1, roams: true,
    start: w => { w.sv.lit = 0 },
    tick: (w, g, el) => {
      const lit = w.sv.lit ?? 0
      if (lit < N_LAMPS) {
        const k = N_LAMPS - 1 - lit, tx = clamp(g.lo + 1 + k * 3 + 1, g.lo, g.hi)
        if (!atSpot(w, tx)) return
        w.dir = -1
        w.ops.push(hold(0.6, 'tuck'))
        w.sv.lit = lit + 1
        return
      }
      w.pose = el % 10 < 5 ? 'cheer' : 'stand'
    },
    every: (w, g, el, f) => { if (f.v === 'fireworks' && (w.sv.lit ?? 0) >= N_LAMPS) fireworks(w, el, g.lo + 1, g.lo + N_LAMPS * 3, 16) },
    back: ({ cv, Z, w, t, live }) => {
      const lit = live ? (w.sv.lit ?? 0) : N_LAMPS
      for (let k = 0; k < N_LAMPS; k++) {
        const on = k >= N_LAMPS - lit
        cv.sprite(on ? (t + k) % 6 < 3 ? DIYA : sp({ f: FLAME, c: CLAY }, '.f.', 'ccc') : DIYA_OUT, Z + k * 6, 5)
      }
    },
  },
  fireworks: {
    w: 8,
    tick: (w, _g, el) => { w.pose = el % 18 >= 6 && el % 18 < 10 ? 'cheer' : 'stand'; w.over = { up: true } },
    every: (w, g, el) => fireworks(w, el, g.lo + 1, g.lo + 14),
  },
  chhath: {
    w: 12,
    start: (w, g) => { w.spot = clamp(g.lo + 9, g.lo, g.hi) },
    tick: w => { w.pose = 'stand'; w.over = { arms: 'up' } },
    tool: () => SOOP,
    back: ({ cv, Z }) => cv.sprite(sp({ o: '#FF7043', y: GOLD }, '.oooo.', 'oyyyyo'), Z + 2, 4),
    front: ({ cv, g, t, w }) => {
      const end = boxPx(w.x) + 20
      for (let x = g.lo * 2; x < Math.min(end, g.cols * 2); x++) { cv.dot(x, 6, (x + Math.floor(t / 3)) % 7 === 0 ? FOAM : SEA); cv.dot(x, 7, SEA) }
    },
  },
  bonfire: {
    w: 8,
    tick: (w, _g, el) => danceTick(w, el),
    every: (w, g, el) => {
      if (el % 3 === 0) emit(w, { x: g.lo + 4 + rnd(-1, 1), y: 1.5, vx: rnd(-0.1, 0.1), vy: -0.2, g: 0, life: 6, ch: '·', c: pick([GOLD, FLAME]) })
      if (el % 20 === 10) for (let i = 0; i < 4; i++) emit(w, { x: w.x - 1, y: 1.5, vx: -rnd(0.3, 0.6), vy: -0.3, g: 0.08, life: 10, ch: '•', c: WHITE }) // popcorn into the fire
    },
    back: ({ cv, Z, t }) => {
      const X = Z + 6, f = t % 4 < 2
      cv.sprite(sp({ r: RED, y: GOLD, o: FLAME }, f ? '..y...' : '...y..', f ? '.oyr..' : '..ryo.', '.oyyo.', 'royyor'), X, 2)
      cv.sprite(sp({ b: BROWN }, 'bb..bb'), X, 6)
    },
  },
  haftsin: {
    w: 9,
    tick: (w, _g, el) => { w.pose = el % 40 < 28 ? 'sit' : el % 4 < 2 ? 'cheer' : 'stand' },
    every: (w, g, el) => { if (el % 5 === 0) fall(w, g, ['•'], [PINK, WHITE], g.lo, g.lo + 9) },
    back: ({ cv, Z, t }) => {
      for (let x = 0; x < 16; x++) cv.dot(Z + x, 4, BROWN)
      for (const x of [1, 14]) { cv.dot(Z + x, 5, BROWN); cv.dot(Z + x, 6, BROWN) }
      cv.sprite(FISHBOWL, Z + 1, 1); cv.dot(Z + 2 + (Math.floor(t / 4) % 3), 2, FLAME)
      cv.sprite(SABZEH, Z + 8, 1)
      cv.sprite(sp({ r: RED }, 'rr', 'rr'), Z + 13, 2)
    },
  },
  hearts: {
    w: 4,
    tick: (w, _g, el) => { w.pose = el % 30 >= 24 ? 'blink' : 'stand' },
    every: (w, _g, el) => { if (el % 6 === 0) emit(w, { x: w.x + rnd(0, CW), y: 1.5, vx: 0, vy: -0.12, g: 0, life: 9, ch: '♥', c: pick([PINK, RED]) }) },
    tool: () => HEART_BALLOON,
  },
  clover: {
    w: 6,
    tick: (w, _g, el) => { danceTick(w, el); if (el % 10 === 0) w.ops.push(beats(hop(1))) },
    every: (w, g, el) => { if (el % 4 === 0) fall(w, g, ['♣'], [LEAF, '#1E9E4A']) },
    hat: () => TOPHAT,
    back: ({ cv, Z }) => cv.sprite(POT_GOLD, Z + 2, 4),
    glyphs: ({ cv, g, t }) => cv.glyph(g.lo + 2 + (Math.floor(t / 4) % 3), 1, '✦', GOLD),
  },
  eggs: {
    w: 0, roams: true,
    tick: (w, g, el) => {
      const eggs = eggCells(g), found = w.sv.found ?? 0
      if (found >= eggs.length) { w.pose = el % 8 < 4 ? 'cheer' : 'stand'; if (el % 40 === 0) w.sv.found = 0; return }
      const tx = clamp((eggs[found] ?? g.lo) - 4, g.lo, g.hi)
      if (!atSpot(w, tx)) return
      w.ops.push(beats(hop(1)), fx('sparks', '', GOLD, 4))
      w.sv.found = found + 1
    },
    hat: () => EARS,
    back: ({ cv, g, w, live }) => {
      const cols = [PINK, BLUE, GOLD, GREEN, PURPLE]
      eggCells(g).forEach((x, i) => { if (!live || i >= (w.sv.found ?? 0)) cv.sprite(sp({ e: cols[i % 5] ?? PINK, w: WHITE }, 'ee', 'ew'), x * 2, 5) })
    },
  },
  water: {
    w: 12,
    start: (w, g) => { if (g.hi >= g.lo + 14) { w.rival = g.lo + 1; w.spot = g.lo + 14 } },
    tick: (w, _g, el) => { w.pose = 'stand'; w.lift = el % 12 < 2 ? 1 : 0 },
    every: (w, _g, el) => {
      if (el % 4 === 0) emit(w, { x: w.x - 1, y: 2, vx: -0.9, vy: -0.2, g: 0.04, life: 10, ch: pick(['·', '°']), c: SWEAT })
      if (w.rival !== UNPLACED && el % 4 === 2) emit(w, { x: w.rival + CW, y: 2, vx: 0.9, vy: -0.2, g: 0.04, life: 10, ch: pick(['·', '°']), c: SWEAT })
    },
    tool: () => GUN,
    partner: (_w, el) => ({ color: RIVAL, tool: GUN, lift: el % 12 >= 6 && el % 12 < 8 ? 1 : 0 }),
  },
  feast: {
    w: 8,
    tick: (w, _g, el) => { const p = el % 24; w.pose = p >= 16 && p < 20 ? 'cheer' : p >= 20 ? 'blink' : 'stand'; if (p === 23) w.mark = { ch: '♥', c: PINK, until: w.t + 8 } },
    every: (w, g, el, f) => { if (f.v === 'pie' && el % 5 === 0) fall(w, g, ['•'], [MARIGOLD, RED, BROWN, GOLD]) },
    back: ({ cv, Z, f }) => {
      for (let x = 0; x < 14; x++) cv.dot(Z + x, 4, BROWN)
      for (const x of [1, 12]) { cv.dot(Z + x, 5, BROWN); cv.dot(Z + x, 6, BROWN) }
      cv.sprite(f.v === 'apple' ? APPLE_HONEY : PIE, Z + 4, f.v === 'apple' ? 1 : 2)
    },
  },
  ghost: {
    w: 6, roams: true,
    tick: (w, g, el) => {
      w.lift = [0, 1, 2, 1][Math.floor(el / 5) % 4] ?? 0
      w.over = { arms: 'up' }
      if (el % 40 === 0) w.ops.push(gotoX(clamp(g.lo + 6 + Math.round(rnd(0, Math.max(0, g.hi - g.lo - 6))), g.lo, g.hi), WALK / 1.5))
      if (el % 40 === 20) w.mark = { ch: '!', c: WHITE, until: w.t + 8 }
    },
    back: ({ cv, Z, t }) => { cv.sprite(PUMPKIN_S, Z + 2, 3); if (t % 8 < 4) cv.dot(Z + 3, 5, FLAME) },
    glyphs: ({ cv, g, t }) => { for (let k = 0; k < 2; k++) cv.glyph(g.lo + ((Math.floor(t / 2) + k * 13) % Math.max(1, g.cols - g.lo)), (Math.floor(t / 3) + k) % 2, t % 4 < 2 ? 'v' : '^', PURPLE) },
  },
  menorah: {
    w: 13, // the menorah (9 cells), then room for the dreidel
    tick: (w, _g, el) => { w.pose = el % 40 < 30 ? 'sit' : 'cheer' },
    // a dreidel spinning on the floor in front of it (2026-12-11: the one-character version read as a blue dot)
    front: ({ cv, w, t, live }) => {
      if (!live) return
      const f = Math.floor(t / 2) % 3, X = boxPx(w.x) - 5 + (Math.floor(t / 3) % 2)
      const body = ['wbb', 'bwb', 'bbw'][f] ?? 'bwb'
      cv.sprite(sp({ h: G, b: BLUE, w: WHITE }, '.h.', 'bbb', body, 'bbb', '.b.'), X, 2)
    },
    back: ({ cv, Z, t, now }) => {
      const nights = clamp(dayOf(now, 'hanukkah') + (new Date(now).getHours() >= 18 ? 1 : 0), 1, 8)
      for (let k = 0; k < 9; k++) {
        const X = Z + k * 2, sham = k === 4
        for (let y = sham ? 1 : 2; y <= 3; y++) cv.dot(X, y, WHITE) // the shamash stands a pixel taller
        cv.dot(X, 4, GOLD)
        const lit = sham || (k > 4 ? 8 - (k - 1) : 8 - k) <= nights // the newest candle is the leftmost
        if (lit) cv.dot(X, sham ? 0 : 1, (t + k) % 6 < 3 ? GOLD : FLAME)
      }
      for (let x = 1; x < 16; x++) cv.dot(Z + x, 4, GOLD)
      cv.dot(Z + 8, 5, GOLD)
      for (let x = 5; x <= 11; x++) cv.dot(Z + x, 6, GOLD)
    },
  },
  gifts: {
    w: 10,
    tick: (w, _g, el) => { w.pose = el % 30 >= 24 ? 'cheer' : 'stand' },
    every: (w, _g, el) => { if (el % 30 === 24) { w.sv.gifts = Math.min(3, (w.sv.gifts ?? 0) + 1); burst(w, w.x - 1, 2, 4, ['✦'], [GOLD]) } },
    back: ({ cv, Z, w, live }) => {
      cv.sprite(TREE, Z + 2, 0)
      const n = live ? (w.sv.gifts ?? 0) : 3
      ;[RED, BLUE, GOLD].slice(0, n).forEach((c, i) => cv.sprite(sp({ c, w: WHITE }, 'cw', 'cc'), Z + 10 + i * 2, 5))
    },
  },
}
function eggCells(g: Geo): number[] {
  const span = g.cols - g.lo - 3
  return [0.1, 0.35, 0.55, 0.75, 0.95].map(f => g.lo + 1 + Math.round(span * f))
}

/** Where a scene begins: its spot, the duel's rival, the festival and what is said first. */
function startFun(w: World, g: Geo, m: string, now: number): void {
  w.ops = []
  if (m === 'beach') w.spot = clamp(g.lo + 12, g.lo, g.hi)
  if (m === 'duel') { w.spot = clamp(Math.round(w.x), g.lo, Math.max(g.lo, g.hi - 15)); w.rival = w.spot + 15 <= g.hi ? w.spot + 15 : UNPLACED }
  if (m === 'cricket') { const toLeft = w.x - g.lo > g.hi - w.x; w.sv.face = toLeft ? -1 : 1; w.spot = toLeft ? g.hi - 3 : g.lo + 3 }
  if (m === 'chai' || m === 'moonwalk') w.spot = clamp(Math.round(w.x), g.lo, g.hi)
  if (m === 'tennis') { const fits = g.hi >= g.lo + 18; w.rival = fits ? g.lo + 1 : UNPLACED; w.spot = fits ? Math.min(g.hi, g.lo + 21) : clamp(Math.round(w.x), g.lo, g.hi); w.sv.rx = w.rival }
  if (m === 'fest') {
    const f = FESTS[season(now, w.force) ?? '']
    w.festId = f?.id ?? ''
    const a = f ? FEST_ACTS[f.act] : undefined
    w.spot = clamp(g.lo + (a?.w ?? 8) + 1, g.lo, g.hi)
    if (f && a) {
      a.start?.(w, g, f)
      const key = `${new Date(now).toDateString()}:${f.id}`
      if (!w.said.includes(key)) {
        w.said.push(key)
        w.sayText = sayOf(f, now)
        const width = g.cols - g.lo, n = [...w.sayText].length
        const len = n <= width - 2 ? ticks(4.5) : n + width + ticks(1) // scrolls when it does not fit
        w.sv.sayFrom = w.t; w.sayUntil = w.t + len
        if (w.showUntil > 0) w.showUntil += len * TICK
        if (w.forceUntil > w.t) w.forceUntil += len
      }
    }
  }
}

/** One tick of a fun scene (ambient: only when no moves are queued). */
function funTick(w: World, g: Geo, m: string): void {
  const el = elOf(w)
  if (m === 'beach') { if (atSpot(w)) { w.pose = 'lounge'; w.dir = 1 } return }
  if (m === 'moonwalk') {
    if (el > 0 && el % 50 === 0) { w.ops.push(hold(1.5, 'stand', 0, null, true), hold(0.6, 'stretch')); return }
    const mv = -w.dir, v = WALK * 0.8, nx = w.x + mv * v
    if (nx < g.lo + 1 || nx > g.hi - 1) { w.dir = -w.dir; return }
    w.x = nx; w.walked += v * 2; w.gait = 'walk'
    if (w.t % 5 === 0) emit(w, { x: w.x + (mv > 0 ? 1 : CW - 2), y: 3, vx: 0, vy: 0, g: 0, life: 3, ch: '·', c: DIM })
    return
  }
  if (m === 'duel') {
    if (w.rival === UNPLACED) { w.pose = el % 12 < 6 ? 'stand' : 'cheer'; return } // no room: it practises alone
    if (Math.abs(w.x - w.spot) > 1.5) { w.ops.push(gotoX(w.spot, RUN)); return }
    const p = el % 32
    w.dir = 1; w.gaze = 1
    w.x = w.spot + (p >= 8 && p < 14 ? 1 : 0)
    w.pose = p >= 27 && p < 31 ? 'tuck' : 'stand'
    if (p === 10 || p === 18 || p === 30) burst(w, (w.x + CW + w.rival) / 2, 1.5, 6, ['✦', '*'], [GOLD, WHITE])
    return
  }
  if (m === 'chai') {
    w.pose = 'sit'
    if (el % 32 >= 22) w.over = { arms: 'up', eyes: 'closed' }
    if (w.t % 5 === 0) emit(w, { x: w.dir > 0 ? w.x + CW - 1 : w.x, y: 1.4, vx: 0, vy: -0.12, g: 0, life: 6, ch: '~', c: '#BBBBBB' })
    if (el % 32 === 31) emit(w, { x: headX(w), y: 1, vx: 0, vy: -0.15, g: 0, life: 6, ch: '♥', c: PINK })
    return
  }
  if (m === 'cricket') {
    if (!atSpot(w)) return
    const d = w.sv.face ?? 1, p = el % 40, batX = w.x + (d > 0 ? CW : -1)
    w.dir = d
    if (p === 4) {
      w.sv.hit = Math.random() < 0.75 ? 1 : 0
      const from = clamp(batX + d * 16, g.lo, g.cols - 1)
      emit(w, { x: from, y: 1.4, vx: (batX - from) / 14, vy: 0, g: 0.009, life: 15, ch: '●', c: RED })
    }
    if (p === 18) {
      w.parts = w.parts.filter(q => q.ch !== '●')
      if (w.sv.hit && Math.random() < 0.5) { emit(w, { x: batX, y: 2, vx: d * 1.1, vy: -0.33, g: 0.02, life: 16, ch: '●', c: RED }); w.mark = { ch: pick(['4', '6']), c: GOLD, until: w.t + 14 } }
      else if (w.sv.hit) { // pushed along the ground: it runs between the wickets (2026-12-11: faster in the sports)
        emit(w, { x: batX, y: 3, vx: d * 0.7, vy: 0, g: 0, life: 14, ch: '●', c: RED })
        const runs = pick([1, 2]), far = clamp(w.spot + d * 6, g.lo, g.hi)
        for (let r = 0; r < runs; r++) w.ops.push(gotoX(far, RUN), gotoX(w.spot, RUN))
        w.mark = { ch: String(runs), c: GOLD, until: w.t + 20 }
      }
      else { emit(w, { x: batX, y: 2.4, vx: -d, vy: 0, g: 0, life: CW + 2, ch: '●', c: RED }); w.sv.out = w.t + 24; w.mark = { ch: '✗', c: RED, until: w.t + 14 } }
    }
    w.sv.swing = p >= 16 && p < 21 ? 1 : 0
    w.pose = p >= 22 && p < 28 && w.sv.hit ? 'cheer' : 'stand'
    return
  }
  if (m === 'football') { football(w, g); return }
  if (m === 'basketball') { basketball(w, g); return }
  if (m === 'tennis') { tennis(w, g, el); return }
  if (m === 'fest') {
    const f = FESTS[w.festId], a = f ? FEST_ACTS[f.act] : undefined
    if (!f || !a) return
    if (w.t < w.sayUntil) { if (atSpot(w)) { w.pose = w.t % 8 < 4 ? 'cheer' : 'stand'; w.dir = -1 } return } // not 'wave': its hand reaches the text's row
    if (!a.roams) { if (!atSpot(w)) return; w.dir = -1 }
    a.tick?.(w, g, el, f)
  }
}

// --- sports (2026-12-11: "I love the cricket one, make football, basketball etc, and make claude move faster") ---
const say = (w: World, k: number, n = 16) => { w.sv.txt = k; w.sv.txtUntil = w.t + n }
/** Football: dribbles at a run from the right toward the goal on the left, shoots; GOAL! or off the post. */
function football(w: World, g: Geo): void {
  const ph = w.sv.ph ?? 0
  if (ph === 0) { if (atSpot(w, Math.max(g.lo, g.hi - 1), RUN)) w.sv.ph = 1; return }
  if (ph === 1) {
    w.dir = -1; w.gait = 'run'; w.gaze = 1
    w.x -= 0.6; w.walked += 1.2
    if (w.x <= g.lo + 8) { w.sv.ph = 2; w.sv.at = w.t; w.sv.miss = Math.random() < 0.25 ? 1 : 0; emit(w, { x: w.x - 1, y: 3, vx: -1.1, vy: -0.25, g: 0.02, life: 5, ch: '●', c: WHITE }) }
    return
  }
  const dt = w.t - (w.sv.at ?? w.t)
  if (ph === 2) {
    w.pose = 'stretch'
    if (dt >= 5) {
      w.sv.ph = 3
      if (w.sv.miss) { say(w, 2); emit(w, { x: g.lo + 3, y: 2, vx: 0.7, vy: -0.3, g: 0.06, life: 10, ch: '●', c: WHITE }) }
      else { say(w, 1, 20); burst(w, g.lo + 2, 1, 10, ['✦', '*', '▪'], SKY); w.ops.push(beats(hop(2)), beats(hop(2))) }
    }
    return
  }
  w.pose = w.sv.miss ? 'stand' : w.t % 6 < 3 ? 'cheer' : 'stand'
  if (dt >= 22) w.sv.ph = 0
}
/** Basketball: dribbles in fast, jumps and shoots at the hoop on the left; swish or off the rim. */
function basketball(w: World, g: Geo): void {
  const ph = w.sv.ph ?? 0, rim = g.lo + 2.5
  if (ph === 0) { if (atSpot(w, clamp(g.lo + 16, g.lo, g.hi), RUN)) w.sv.ph = 1; return }
  if (ph === 1) {
    w.dir = -1; w.gait = 'run'; w.gaze = 1
    w.x -= 0.45; w.walked += 0.9
    if (w.x <= g.lo + 7) {
      w.sv.ph = 2; w.sv.at = w.t; w.sv.miss = Math.random() < 0.25 ? 1 : 0
      const x0 = w.x - 1, y0 = 1.5, n = 10, gg = 0.08, yr = 1
      emit(w, { x: x0, y: y0, vx: (rim - x0) / n, vy: (yr - y0 - (gg * n * (n - 1)) / 2) / n, g: gg, life: n, ch: '●', c: BBALL })
    }
    return
  }
  const dt = w.t - (w.sv.at ?? w.t)
  if (ph === 2) {
    w.pose = dt < 4 ? 'stretch' : 'stand'; w.lift = dt < 4 ? ([1, 2, 2, 1][dt] ?? 0) : 0
    if (dt >= 10) {
      w.sv.ph = 3
      if (w.sv.miss) { say(w, 4); emit(w, { x: rim, y: 1, vx: 0.6, vy: -0.35, g: 0.08, life: 10, ch: '●', c: BBALL }) }
      else { say(w, 3); emit(w, { x: rim, y: 1.2, vx: 0, vy: 0.35, g: 0.02, life: 5, ch: '●', c: BBALL }) }
    }
    return
  }
  w.pose = !w.sv.miss && w.t % 6 < 3 ? 'cheer' : 'stand'
  if (dt >= 18) w.sv.ph = 0
}
/** Tennis: a rally over the net with the blue Clawd, both darting to the ball; a point every few shots. */
function tennis(w: World, g: Geo, el: number): void {
  if (!atSpot(w, w.spot, RUN) && el < 20) return
  w.dir = w.rival === UNPLACED ? -1 : -1
  const p = el % 12, hitter = Math.floor(el / 12) % 2 // 0: Clawd hits toward the rival, 1: the rival hits back
  const myX = w.x, rx = w.rival === UNPLACED ? g.lo : (w.sv.rx ?? w.rival)
  if (p === 0) {
    const shot = (w.sv.shots = (w.sv.shots ?? 0) + 1)
    const ace = shot % 5 === 0
    const from = hitter === 0 ? myX - 1 : rx + CW, to = hitter === 0 ? rx + CW : myX - 1
    const n = 12, gg = 0.06, y0 = 2, yr = 2
    emit(w, { x: from, y: y0, vx: (to - from + (ace ? (hitter ? 4 : -4) : 0)) / n, vy: (yr - y0 - (gg * n * (n - 1)) / 2) / n, g: gg, life: ace ? n + 4 : n, ch: '●', c: TBALL })
    if (hitter === 0) w.pose = 'cheer'
    if (ace) { w.sv.score = ((w.sv.score ?? 0) % 5) + 1; say(w, 4 + (w.sv.score ?? 1), 14) }
  }
  // the receiver darts a cell or two to meet it, fast; then back
  if (p === 4) {
    if (hitter === 1) w.x = clamp(w.spot + pick([-1, 0, 1]), g.lo, g.hi)
    else if (w.rival !== UNPLACED) w.sv.rx = clamp(w.rival + pick([-1, 0, 1]), g.lo, g.hi)
  }
  if (p === 9 && hitter === 1) w.pose = 'cheer'
}
function drawSports(cv: Canvas, w: World, g: Geo, m: string, t: number): void {
  const X = g.lo * 2 + 1
  if (m === 'football') { // goal on the left, its mouth to the right: crossbar, post and a dim net
    for (let x = X; x <= X + 5; x++) cv.dot(x, 2, WHITE)
    for (let y = 2; y <= 6; y++) cv.dot(X + 5, y, WHITE)
    for (let y = 3; y <= 6; y++) for (let x = X; x <= X + 4; x++) if ((x + y) % 2 === 0) cv.dot(x, y, DIM)
  }
  if (m === 'basketball') { // pole, backboard, orange rim, dim net
    for (let y = 1; y <= 6; y++) cv.dot(X, y, G)
    for (let y = 0; y <= 2; y++) cv.dot(X + 1, y, WHITE)
    for (let x = X + 2; x <= X + 5; x++) { cv.dot(x, 2, RIM); if (x % 2 === 0) cv.dot(x, 3, DIM) }
  }
  if (m === 'tennis' && w.rival !== UNPLACED) { // the net halfway between them
    const nx = Math.round((boxPx(w.rival) + 18 + boxPx(w.spot)) / 2)
    for (let y = 4; y <= 6; y++) cv.dot(nx, y, WHITE)
  }
}
function drawSportsGlyphs(cv: Canvas, w: World, g: Geo, m: string, t: number): void {
  // the ball at its feet while it dribbles
  if (m === 'football' && (w.sv.ph ?? 0) === 1) cv.glyph(Math.floor(w.x) - 1 - (t % 4 < 2 ? 0 : 1), 3, '●', WHITE)
  if (m === 'basketball' && (w.sv.ph ?? 0) === 1) cv.glyph(Math.floor(w.x) - 1, t % 4 < 2 ? 2 : 3, '●', BBALL)
  if (w.t < (w.sv.txtUntil ?? 0)) {
    const txt = SPORT_TEXT[w.sv.txt ?? 0] ?? ''
    sayLine(cv, m === 'tennis' ? Math.round((g.lo + g.cols - txt.length) / 2) : g.lo + 1, 0, txt, GOLD)
  }
}

/** The beach (2026-12-11): waves running in and out on the left, sand, an umbrella over the spot. */
function drawBeach(cv: Canvas, g: Geo, t: number, spot: number): void {
  const x0 = g.lo * 2, reach = x0 + 15 + Math.round(5 * Math.sin(t / 9))
  for (let x = x0; x < g.cols * 2; x++) {
    if (x < reach) {
      cv.dot(x, 6, x >= reach - 2 ? FOAM : SEA); cv.dot(x, 7, SEA)
      if (x < x0 + 8) { cv.dot(x, 5, SEA); cv.dot(x, 4, (x + Math.floor(t / 3)) % 7 === 0 ? FOAM : SEA) }
    } else cv.dot(x, 7, SAND)
  }
  const U = boxPx(spot) + 2
  cv.sprite(UMBRELLA, U, 0)
  for (let y = 2; y <= 5; y++) cv.dot(U + 7, y, G)
}
/** Lying on its back on the sand, knees up, head toward the sea; returns the body's left px. */
function drawLounge(cv: Canvas, box: number, color: string): number {
  const L = box + 2
  for (let x = L; x < L + 14; x++) { cv.dot(x, 6, color); cv.dot(x, 7, color) }
  cv.dot(L + 10, 5, color); cv.dot(L + 12, 5, color) // knees
  cv.dot(L - 1, 6, color); cv.dot(L - 2, 5, color) // an arm behind the head
  return L
}
/** The bed (2026-12-11): headboard behind, the creature facing out, a sheet and blanket to its chin. */
function drawBedBack(cv: Canvas, left: number, top: number): void {
  for (let y = top; y <= top + 3; y++) for (let x = left - 3; x <= left + 14; x++) cv.dot(x, y, BROWN)
}
function drawBedFront(cv: Canvas, left: number, top: number): void {
  for (let x = left - 3; x <= left + 14; x++) { cv.dot(x, top + 2, WHITE); cv.dot(x, top + 3, BLANKET); cv.dot(x, top + 4, BROWN) }
  cv.dot(left - 3, top + 5, BROWN); cv.dot(left + 14, top + 5, BROWN)
}
/** The mundu (user 2026-12-11): cream cloth from the waist to the feet, the gold kasavu running down the front
 *  fold. One piece fixed to the body (no stripe of its own that shifts while walking). The kasavu is two px on one
 *  cell column, so no cell has to hold three colours. */
const CREAM = '#F1E4BE'
function drawMundu(cv: Canvas, out: BodyOut, facing: number, look: Look): void {
  if (look.shape !== 'normal' || look.upside) return
  const y0 = out.top + 3, y1 = look.sit ? y0 : out.top + 4
  for (let y = y0; y <= y1; y++) for (let x = out.left; x < out.left + out.w; x++) cv.dot(x, y, CREAM)
  const fold = facing >= 0 ? out.left + out.w - 4 : out.left + 2
  const X = fold - (((fold % 2) + 2) % 2)
  for (let y = y0; y <= y1; y++) { cv.dot(X, y, GOLD); cv.dot(X + 1, y, GOLD) }
}
/** Sky by the hour when nothing else is on: a rising sun, a setting one, or stars. */
function drawDaypart(cv: Canvas, g: Geo, now: number, t: number): void {
  const h = new Date(now).getHours(), X = (g.cols - 4) * 2
  if (h >= 6 && h < 9) cv.sprite(SUN, X, 2)
  else if (h >= 17 && h < 19) cv.sprite(sp({ o: '#FF7043' }, 'o.o.o', '.ooo.', 'ooooo'), X, 3)
}
function drawStars(cv: Canvas, g: Geo, now: number, t: number): void {
  const h = new Date(now).getHours()
  if (h >= 20 || h < 5) for (let x = g.lo + 2; x < g.cols - 1; x += 7) cv.glyph(x + (x % 3), (x % 2), (t + x) % 24 < 3 ? '✦' : '·', (x % 3) ? WHITE : GOLD)
}

/** The hammering is over: what it built bursts into bits that fade, so nothing is left lying around (2026-12-11). */
function crumble(w: World): void {
  laidPx(w).forEach((b, i) => { if (i % 4 === 0) emit(w, { x: b.x / 2, y: b.y / 2, vx: rnd(-0.8, -0.2), vy: rnd(-0.6, -0.2), g: 0.12, life: 10, ch: '▪', c: b.c }) })
  w.laid = 0
}

const NEAR_EDGE = 3 // cells
/** A walk that ends at an edge goes on past it and comes in from the other side (2026-12-11). */
function wrapAtEdge(w: World, g: Geo): void {
  const span = g.hi - g.lo
  if (w.shown === 'build' || FUN.has(w.shown) || span < 4 * NEAR_EDGE) return
  const dir = w.x <= g.lo + NEAR_EDGE && w.dir < 0 ? -1 : w.x >= g.hi - NEAR_EDGE && w.dir > 0 ? 1 : 0
  // comes to rest twice that far from the other edge, so it does not wrap straight back
  if (dir !== 0) w.ops.unshift({ k: 'off', dir, phase: 0, back: dir > 0 ? (2 * NEAR_EDGE) / span : 1 - (2 * NEAR_EDGE) / span })
}

function step(w: World, g: Geo, now: number): void {
  w.t++
  if (w.x === UNPLACED) w.x = Math.round(g.lo + (g.hi - g.lo) * 0.6)
  // the mood shown (crab-buddy's dwell: a new mood waits until the old one has shown DWELL, unless it must cut in)
  const m = moodNow(w, now)
  // results and questions cut in at once; otherwise every mood seen gets its turn, MIN_SHOW each, in order
  let next: string | undefined
  if (CUT.has(m) && m !== w.shown) { next = m; w.queue = [] }
  else if (w.queue.length > 0 && w.busy) { if (now - w.shownAt >= MIN_SHOW || w.shown === 'doze') next = w.queue.shift() }
  // starting to think (or to sing when asked) does not wait while it is only idling (2026-12-11: the show came too late)
  else if (m !== w.shown && (now - w.shownAt >= DWELL || w.shown === 'doze' || (m === 'think' && (w.shown === 'idle' || FUN.has(w.shown))) || (m === 'doze' && w.sleeping) || w.t < w.singUntil || w.t < w.forceUntil)) next = m
  if (next !== undefined && next !== w.shown) {
    if (w.shown === 'build') crumble(w)
    if (w.rival !== UNPLACED) { burst(w, w.rival + CW / 2, 2, 8, ['*', '·', '✦'], [WHITE, DIM]); w.rival = UNPLACED } // the rival goes in a puff
    w.shown = next; w.shownAt = now; w.sceneAt = w.t; w.sv = {}
    if (next === 'build') startBuild(w, g)
    if (FUN.has(next)) startFun(w, g, next, now)
    if (next === 'fest') w.festAt = now
    if (next === 'think') w.thinkAt = w.t - (w.thinkN++ % 2) * ACT_TICKS
  }
  if (w.shown === 'build' && w.buildX < 0) startBuild(w, g) // the band opened mid-build
  // this tick's motion: ops and the scene set it again
  w.gait = 'none'; w.gaze = 0; w.over = null
  if (w.pet === 'held') {
    w.pose = 'flat'; w.lift = 0
    if (w.t % 4 === 0) emit(w, { x: headX(w) + rnd(-2, 2), y: 1, vx: rnd(-0.1, 0.1), vy: -0.15, g: 0, life: 7, ch: '♥', c: pick([PINK, RED]) })
  } else if (!playOp(w, g)) ambient(w, g, w.shown)
  if (w.shown === 'fest' && w.pet === 'none' && w.t >= w.sayUntil) {
    const f = FESTS[w.festId], a = f ? FEST_ACTS[f.act] : undefined
    if (f && a?.every) a.every(w, g, elOf(w), f)
  }
  if (w.x > g.hi && !w.ops.some(o => o.k === 'off')) w.x = g.hi
  if (w.x < g.lo && !w.ops.some(o => o.k === 'off')) w.x = g.lo
  // the scene's moving bits
  const sweat = w.busy && now - w.turnAt > LONG
  if (sweat && w.t % 7 === 0) emit(w, { x: w.x + pick([1, CW - 2]), y: 1, vx: 0, vy: 0.25, g: 0.05, life: 8, ch: '·', c: SWEAT })
  if (w.shown === 'doze' && w.t % 12 === 0) emit(w, { x: w.x + CW - 1, y: 0.6, vx: 0.12, vy: -0.08, g: 0, life: 14, ch: w.t % 24 ? 'z' : 'Z', c: SNOOZE })
  if (w.shown === 'fixed' && w.t % 3 === 0) runFx(w, g, fx('confetti', '', WHITE, 2) as Extract<Op, { k: 'fx' }>)
  // calendar particles (crab-buddy: disco ball, snow, sparkler)
  const s = season(now, w.force)
  const calm = w.shown === 'idle' || w.shown === 'done' || (w.shown === 'doze' && s === 'weekend')
  if (calm && s === 'friday' && Math.floor(now / SCENE_MS) % 3 === 2 && w.t % 3 === 0) emit(w, { x: g.lo + 3 + rnd(-3, 3), y: 1, vx: 0, vy: 0.2, g: 0, life: 10, ch: '·', c: pick([RED, GOLD, BLUE, PINK]) })
  if (calm && s === 'christmas' && w.t % 4 === 0) emit(w, { x: rnd(g.lo, g.cols - 1), y: 0, vx: rnd(-0.05, 0.05), vy: 0.12, g: 0, life: 30, ch: pick(['·', '*']), c: WHITE })
  if (w.shown === 'done' && s === 'newYear' && w.t % 2 === 0) emit(w, { x: w.dir > 0 ? w.x + CW : w.x - 1, y: 1, vx: rnd(-0.4, 0.4), vy: rnd(-0.4, 0), g: 0.08, life: 6, ch: '✦', c: pick([GOLD, WHITE]) })
  for (const p of w.parts) { p.x += p.vx; p.y += p.vy; p.vy += p.g; p.age++ }
  w.parts = w.parts.filter(p => p.age < p.life && p.y > -1 && p.y < ROWS + 1)
  if (w.spark) {
    w.spark.x += w.spark.vx
    if (w.spark.x < g.lo + 1 || w.spark.x > g.cols - 2) w.spark.vx = -w.spark.vx
    if (!w.ops.some(o => o.k === 'chase')) w.spark = null
  }
  if (w.mark && w.t >= w.mark.until) w.mark = null
  if (w.emote && w.t >= w.emote.until) w.emote = null
  // minis: wander, and run off the right edge when their subagent is done (clawd spawnMini / leave)
  for (const k of w.minis) {
    if (k.leaving) { k.x += 1; k.dir = 1; k.walked += 2; continue }
    if (Math.abs(k.to - k.x) < 1e-6) k.to = Math.round(rnd(g.lo, g.cols - 5))
    const d = k.to - k.x, dx = Math.min(Math.abs(d), 0.25)
    if (dx > 0) { k.dir = d > 0 ? 1 : -1; k.x += k.dir * dx; k.walked += dx * 2 }
  }
  w.minis = w.minis.filter(k => k.x < g.cols + 1)
}

// --- props from the hooks ----------------------------------------------------------------------------------------
const QUIET = new Set(['think', 'done', 'idle']) // what a heartbeat turn shows: no reason to wake
function absorb(w: World, p: Props, now: number): void {
  // asleep: a turn without a prompt (the cachebeat heartbeat) or autopick does not wake it; the user's prompt, a tool at
  // work, a question for the user, petting or /clawd show do
  const prompted = parse<Cue[]>(p.cues, []).some(c => c.n > w.cueN && (c.kind === 'prompt' || c.kind === 'show' || c.kind === 'sing'))
  if (w.sleeping && (prompted || (p.moodN !== w.moodN && !QUIET.has(p.mood)))) { w.sleeping = false; w.lastActive = now; w.ops = [] }
  if (w.sleeping) {
    w.mood = p.mood; w.moodN = p.moodN; w.busy = p.isBusy; w.queue = []
    w.cueN = Math.max(w.cueN, maxCue(p))
    w.force = p.season
    if (p.skin !== w.skinJson) { w.skinJson = p.skin; w.skin = parse<SkinArt | null>(p.skin, null) }
    return
  }
  if (p.moodN !== w.moodN) {
    w.mood = p.mood; w.moodN = p.moodN; w.lastActive = now
    if (p.mood !== 'think' && !CUT.has(p.mood) && w.queue[w.queue.length - 1] !== p.mood) {
      w.queue.push(p.mood)
      if (w.queue.length > 5) w.queue.shift()
    }
    w.until = HELD.has(p.mood) ? now + HOLD : 0
    if (w.shown === 'doze') w.ops = []
  }
  w.force = p.season
  w.resting = Boolean(p.isResting)
  if (p.skin !== w.skinJson) { w.skinJson = p.skin; w.skin = parse<SkinArt | null>(p.skin, null) }
  if (p.isBusy !== w.busy) { if (p.isBusy) w.turnAt = now; w.busy = p.isBusy; w.lastActive = now; if (!p.isBusy) w.queue = [] } // the turn's moods are not replayed into idle
  for (const c of parse<Cue[]>(p.cues, [])) {
    if (c.n <= w.cueN) continue
    w.cueN = c.n
    if (w.pet === 'held') continue
    const times = Math.max(1, Math.min(5, c.times ?? 1))
    if (c.kind === 'prompt') { w.ops = [beats(hop(2))] }
    if (c.kind === 'sing') { w.singUntil = w.t + ticks(20); w.ops = []; w.queue = [] }
    if (c.kind === 'show' && c.name) { w.forceShow = c.name; w.forceUntil = w.t + ticks((SCENE_LENS[c.name] ?? 20_000) / 1000 + (c.name === 'fest' ? 6 : 0)); w.ops = []; w.queue = []; if (c.name === 'fest') w.said = []; if (w.shown === c.name) w.shown = 'restart' } // the same scene asked again starts over
    if (c.kind === 'error') { w.ops = opsOf({ do: 'trip' }); w.mark = { ch: w.mood === 'testf' ? '✗' : '!', c: w.mood === 'testf' ? RED : '#EF9F27', until: w.t + 25 } }
    if (c.kind === 'turnEnd') w.ops = opsOf({ do: pick(['celebrate', 'backflip', 'dance', 'jump']) })
    if (c.kind === 'testPass') { w.ops = [beats(hop(3)), beats(hop(3))]; w.mark = { ch: '✓', c: GREEN, until: w.t + 25 } }
    if (c.kind === 'fixed') { w.ops = [beats(hop(4)), fx('confetti', '', WHITE, 16)]; w.mark = { ch: '✓', c: GREEN, until: w.t + 25 } }
    if ((w.shown === 'build' || FUN.has(w.shown)) && (c.kind === 'play' || c.kind === 'emote')) continue // it keeps hammering; autopick and /clawd acts wait
    if (c.kind === 'play' && c.steps) w.ops = Array.from({ length: times }, () => (c.steps ?? []).flatMap(s => opsOf(s))).flat()
    if (c.kind === 'emote' && c.emote) w.ops = [fx('emote', '', WHITE, ticks(c.emote.dur), c.emote), beats(hop(2))]
  }
  const want = parse<MiniInfo[]>(p.minis, [])
  for (const m of want) {
    const have = w.minis.find(k => k.id === m.id)
    if (!have) w.minis.push({ id: m.id, c: m.color, x: w.x + (Math.random() < 0.5 ? -4 : CW), to: w.x, walked: 0, dir: 1, leaving: m.isLeaving })
    else have.leaving = m.isLeaving
  }
  for (const k of w.minis) if (!want.some(m => m.id === k.id)) k.leaving = true
}
/** Build starts: stop on a whole cell, face the side with more room, take the next plan, anchored past the hammer. */
function startBuild(w: World, g: Geo): void {
  w.ops = []
  w.x = clamp(Math.round(w.x), g.lo, g.hi)
  const roomL = w.x - g.lo, roomR = g.cols - (w.x + CW)
  w.dir = roomL >= roomR ? -1 : 1
  w.pileDir = w.dir
  w.plan = (w.plan + 1) % PLANS.length
  w.laid = 0
  const hw = wide(HAMMER_DOWN)
  // far enough from that edge for the whole build to be in view (2026-12-11); it runs there before hammering
  const reach = wide(BUILDS[w.plan] as Sprite) - 1
  const far = w.dir > 0 ? front(0, 1, 1) + hw + reach : front(0, -1, hw) - 1 - reach // px from the box's left px
  w.buildX = w.dir > 0 ? clamp(w.x, g.lo, Math.max(g.lo, Math.floor((g.cols * 2 - 1 - far) / 2))) : clamp(w.x, Math.min(g.hi, g.lo + Math.ceil(-far / 2)), g.hi)
  const box = boxPx(w.buildX)
  w.pileX = w.dir > 0 ? front(box, 1, 1) + hw : front(box, -1, hw) - 1 // the build's edge right past the hammer's head
}

// --- drawing -------------------------------------------------------------------------------------------------------
type Cell = { ch: string; c: string; bg?: string }
class Canvas {
  g: Geo
  cells: (Cell | null)[][]
  px: (string | null)[][]
  constructor(g: Geo) {
    this.g = g
    this.cells = Array.from({ length: ROWS }, () => Array<Cell | null>(g.cols).fill(null))
    this.px = Array.from({ length: PXH }, () => Array<string | null>(g.cols * 2).fill(null))
  }
  put(x: number, y: number, ch: string, c: string): void {
    x = Math.round(x); y = Math.round(y)
    if (y < 0 || y >= ROWS || x < this.g.lo || x >= this.g.cols) return
    const row = this.cells[y]
    if (row) row[x] = { ch, c }
  }
  /** A glyph on top of the pixels, only where no pixel is (clawd frameCells: particles fill empty cells). */
  glyph(x: number, y: number, ch: string, c: string): void {
    const cell = this.cells[Math.round(y)]?.[Math.round(x)]
    if (!cell || cell.ch === ' ') this.put(x, y, ch, c)
  }
  text(x: number, y: number, s: string, c: string): void { [...s].forEach((ch, i) => { if (ch !== ' ') this.put(x + i, y, ch, c) }) }
  dot(X: number, Y: number, c: string): void {
    X = Math.round(X); Y = Math.round(Y)
    const row = this.px[Y]
    if (row && X >= this.g.lo * 2 && X < row.length) row[X] = c
  }
  /** A sprite with its top-left pixel at (X, Y), mirrored when `flip`. */
  sprite(s: Sprite, X: number, Y: number, flip = false): void {
    const n = wide(s)
    s.rows.forEach((r, y) => [...r].forEach((ch, x) => {
      const c = s.pal[ch]
      if (c) this.dot(X + (flip ? n - 1 - x : x), Y + y, c)
    }))
  }
  /** Pixels into quadrant cells (clawd frameCells): the body's colour, else the commonest, is the glyph's colour;
   *  the cell's other pixels become its background when they fill at least half of the rest. */
  encode(main: string): void {
    const most = (cs: string[]) => {
      const n: Record<string, number> = {}
      for (const c of cs) n[c] = (n[c] ?? 0) + 1
      return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0]
    }
    for (let cy = 0; cy < ROWS; cy++) for (let cx = this.g.lo; cx < this.g.cols; cx++) {
      const q = [this.px[cy * 2]?.[cx * 2], this.px[cy * 2]?.[cx * 2 + 1], this.px[cy * 2 + 1]?.[cx * 2], this.px[cy * 2 + 1]?.[cx * 2 + 1]].map(c => c ?? null)
      const filled = q.filter((c): c is string => c !== null)
      if (filled.length === 0) continue
      const fg = q.includes(main) ? main : (most(filled) ?? main)
      let mask = 0
      const rest: (string | null)[] = []
      q.forEach((c, bit) => { if (c === fg) mask |= 1 << bit; else rest.push(c) })
      const others = rest.filter((c): c is string => c !== null)
      const bg = others.length > 0 && others.length * 2 >= rest.length ? most(others) : undefined
      const row = this.cells[cy]
      if (row) row[cx] = bg ? { ch: QUAD[mask] ?? '█', c: fg, bg } : { ch: QUAD[mask] ?? '█', c: fg }
    }
  }
  rows(): { lead: number; segs: [string, string, string | undefined][] }[] {
    return this.cells.map(row => {
      let last = row.length - 1
      while (last >= this.g.lo && !row[last]) last--
      const segs: [string, string, string | undefined][] = []
      for (let x = this.g.lo; x <= last; x++) {
        const cell = row[x] ?? { ch: ' ', c: O }
        const prev = segs[segs.length - 1]
        if (prev && prev[1] === cell.c && prev[2] === cell.bg) prev[0] += cell.ch
        else segs.push([cell.ch, cell.c, cell.bg])
      }
      return { lead: this.g.lo, segs }
    })
  }
}

/** A body to draw: where it stands (centre px, lift px), which way it faces, how it looks and moves. */
type BodyIn = { cx: number; y: number; facing: number; look: Look; gait: Gait; walked: number; gaze: number; t: number; color: string; isMini: boolean; tool: Sprite | null }
type BodyOut = { top: number; left: number; w: number }

/** clawd's drawBody, ported: body with eye holes, arms by pose, legs by gait, the lean of a run, the held tool.
 *  Upside down (this mod's backflip) mirrors the box top to bottom. */
function drawBody(cv: Canvas, b: BodyIn): BodyOut {
  const look = b.look
  const s = (b.isMini ? MINI_SHAPES : SHAPES)[look.shape]
  const airborne = b.y > 0
  // legs, in local x (forward = +x), and how long they are
  let legs = b.isMini ? [1, s.w - 2] : [1, 3, s.w - 4, s.w - 2]
  let legLen = 1
  if (look.shape === 'flat' || look.shape === 'squash' || look.sit) legLen = 0
  else if (airborne) legLen = look.shape === 'stretch' ? 0 : 1 // rising: tucked; falling: they hang
  else if (b.gait === 'run') {
    const phase = Math.floor(b.walked / 3) % 2
    if (b.isMini) legs = phase ? [0, s.w - 3] : [2, s.w - 1]
    else legs = phase ? [0, 2, s.w - 3, s.w - 1] : [2, 4, s.w - 5, s.w - 3]
  } else if (b.gait === 'walk') {
    // clawd's walk: all legs down, one pair up, all down, the other pair up. clawd steps a phase per 2 px at
    // 12 px/s (~170 ms); this walk is 5.6 px/s, so a phase per px keeps that tempo (~180 ms) and no walking tick
    // repeats the frame before it (the body moves 2 ticks in 3, the legs change on the third)
    const phase = Math.floor(b.walked) % 4
    if (b.isMini) {
      if (phase === 1) legs = [legs[0] ?? 1]
      if (phase === 3) legs = [legs[1] ?? 4]
    } else {
      if (phase === 1) legs = [legs[1] ?? 3, legs[3] ?? 10]
      if (phase === 3) legs = [legs[0] ?? 1, legs[2] ?? 8]
    }
  }
  const feet = GROUND - Math.round(b.y)
  legLen = Math.max(0, Math.min(legLen, feet - s.h + 1)) // the head never leaves the band
  const bottom = feet - legLen
  const top = bottom - s.h + 1
  const left = Math.round(b.cx - s.w / 2)
  const lean = !airborne && b.gait === 'run' ? 1 : 0
  const at = (lx: number, r: number, c: string) =>
    cv.dot(b.facing >= 0 ? left + lx : left + s.w - 1 - lx, look.upside ? feet - r : top + r, c)

  // eye holes
  const holes = new Set<string>()
  if (look.eyes !== 'closed') {
    const isDown = look.eyes === 'down' && s.eyeRow + 2 < s.h
    for (const ex of s.eyes) {
      const hx = ex + clamp(b.gaze, -1, 1)
      const hy = look.up && s.eyeRow > 0 ? s.eyeRow - 1 : isDown ? s.eyeRow + 1 : s.eyeRow
      holes.add(`${hx},${hy}`)
      const wider = hy + 2 < s.h ? hy + 1 : hy > 1 ? hy - 1 : -1
      if (look.eyes === 'wide' && wider >= 0) holes.add(`${hx},${wider}`)
    }
  }
  for (let r = 0; r < s.h; r++) {
    const shift = lean && r < s.h / 2 ? 1 : 0
    for (let col = 0; col < s.w; col++) if (!holes.has(`${col},${r}`)) at(col + shift, r, b.color)
  }

  // arms: [dx, dy] from the body's edge on the arm row, back arm then front arm (clawd CLAWD_ARMS)
  const flip = Math.floor(b.t / 2) % 2 === 1
  type D = [number, number][]
  const OUT: D = b.isMini ? [[1, 0]] : [[1, 0], [2, 0]]
  const UP: D = b.isMini ? [[1, -1]] : [[1, -1], [2, -2]]
  const DOWN: D = [[1, 1]]
  const RAISED: D = b.isMini ? [[1, 0]] : [[1, -1], [1, -2]]
  const isLow = b.isMini || Boolean(b.tool)
  const WAVE: D[] = isLow ? [RAISED, UP] : [[[1, -1], [1, -2], [0, -3]], [[1, -1], [1, -2], [1, -3]], [[1, -1], [2, -2], [3, -3]], [[1, -1], [1, -2], [1, -3]]]
  const waving = WAVE[isLow ? Number(flip) : b.t % WAVE.length] ?? RAISED
  let back: D = OUT, front: D = OUT
  if (look.arms === 'up') back = front = UP
  else if (look.arms === 'down') back = front = DOWN
  else if (look.arms === 'wave') front = waving
  else if (look.arms === 'flail') [back, front] = flip ? [UP, DOWN] : [DOWN, UP]
  else if (look.arms === 'none') back = front = []
  for (const [dx, dy] of back) at(-dx, s.armRow + dy, b.color)
  for (const [dx, dy] of front) at(s.w - 1 + dx, s.armRow + dy, b.color)
  // the held tool (clawd drawTool): its bottom row's first pixel one px past the hand
  const hand = front[front.length - 1]
  if (hand && b.tool) {
    const tool = b.tool, last = tool.rows.length - 1
    const grip = Math.max(0, [...(tool.rows[last] ?? '')].findIndex(ch => tool.pal[ch] !== undefined))
    const hx = s.w - 1 + hand[0], hy = s.armRow + hand[1]
    tool.rows.forEach((line, r) => [...line].forEach((ch, col) => { const c = tool.pal[ch]; if (c) at(hx + 1 + col - grip, hy + r - last, c) }))
  }
  for (const lx of legs) for (let r = 1; r <= legLen; r++) at(lx, s.h - 1 + r, b.color)
  return { top, left, w: s.w } // upside down the box spans the same rows
}

/** A skin's body (clawd drawWorn, without wiggly legs): normal or squash rows, eyes `o` as holes, legs by gait. */
function drawSkin(cv: Canvas, skin: SkinArt, b: BodyIn): BodyOut {
  const look = b.look
  const low = look.shape === 'squash' || look.shape === 'flat'
  const base = low ? skin.squash : skin.normal
  const rows = look.eyes === 'closed' ? base.map(r => r.replace(/o/g, '#')) : base
  const h = rows.length
  const sw = Math.max(1, ...rows.map(r => r.length)), nw = Math.max(1, ...skin.normal.map(r => r.length))
  const airborne = b.y > 0
  let legLen = low || look.sit ? 0 : skin.legLength
  let legs = skin.legs.map(x => (nw > 1 ? Math.round((x * (sw - 1)) / (nw - 1)) : x))
  if (!airborne && b.gait !== 'none') {
    const phase = Math.floor(b.walked) % 4 // as drawBody
    if (phase === 1) legs = legs.filter((_, k) => k % 2 === 0)
    if (phase === 3) legs = legs.filter((_, k) => k % 2 === 1)
  }
  const feet = GROUND - Math.round(b.y)
  legLen = Math.max(0, legLen)
  const bottom = feet - legLen
  const top = bottom - h + 1
  const left = Math.round(b.cx - sw / 2)
  const at = (lx: number, r: number, c: string) => cv.dot(b.facing >= 0 ? left + lx : left + sw - 1 - lx, look.upside ? feet - r : top + r, c)
  rows.forEach((line, r) => [...line].forEach((ch, col) => {
    const c = ch === '#' ? skin.color : ch === '+' ? skin.accent : null
    if (c) at(col, r, c)
  }))
  for (const lx of legs) for (let r = 1; r <= legLen; r++) at(lx, h - 1 + r, skin.color)
  return { top, left, w: sw }
}

function funTool(w: World, m: string, fest: FestDef | undefined, fa: FestAct | undefined): Sprite | null {
  const el = elOf(w)
  if (m === 'duel') return el % 32 === 8 || el % 32 === 9 ? SWORD_UP : SWORD
  if (m === 'chai') return CHAI
  if (m === 'cricket') return w.sv.swing ? BAT_SWING : BAT
  if (m === 'tennis') return RACKET
  if (m === 'fest' && fest && fa && w.t >= w.sayUntil) return fa.tool?.(w, el, fest) ?? null
  return null
}

function draw(w: World, g: Geo, s: Season | undefined, still: boolean, now: number): Canvas {
  const skin = w.skin
  const cv = new Canvas(g)
  const box = boxPx(w.x)
  const m = w.shown
  const t = still ? 0 : w.t
  // fun scenes and festivals: the festival scene keeps the festival it started with
  const fest = m === 'fest' ? FESTS[w.festId] : FESTS[s ?? '']
  const fa = fest ? FEST_ACTS[fest.act] : undefined
  const live = m === 'fest' && w.t >= w.sayUntil
  const showFest = Boolean(fest && fa && (live || m === 'idle' || m === 'done'))
  const el = elOf(w)
  const ctx = (out: BodyOut | null): FestCtx | null => (fest && fa && showFest ? { cv, w, g, t, el, f: fest, live, Z: zoneOf(g), now, out } : null)
  const c0 = ctx(null)
  if (m === 'beach') drawBeach(cv, g, t, w.spot)
  drawSports(cv, w, g, m, t)
  if (c0) fa?.back?.(c0)
  if (!fest && (m === 'idle' || m === 'doze' || m === 'chai')) drawDaypart(cv, g, now, t)
  if (m === 'cricket') cv.sprite(w.t < (w.sv.out ?? 0) ? STUMPS_DOWN : STUMPS, (w.sv.face ?? 1) > 0 ? boxPx(w.spot) - 4 : boxPx(w.spot) + 18, 3)
  // what it is building, only while hammering
  if (m === 'build') for (const b of laidPx(w)) cv.dot(b.x, b.y, b.c)
  // the scene's prop, in front of the creature, mirrored with it
  const held = (spr: Sprite, Y: number) => cv.sprite(spr, front(box, w.dir, wide(spr)), Y, w.dir < 0)
  const prop = (spr: Sprite, Y: number) => cv.sprite(spr, front(box, w.dir, wide(spr) + 1) + (w.dir > 0 ? 1 : 0), Y, w.dir < 0)
  if (m === 'build') {
    // the hammer, from the first frame of the scene; handle toward the creature, flush against its box
    const up = t % 6 < 3
    held(up ? HAMMER_UP : HAMMER_DOWN, up ? HAMMER_UP_Y : HAMMER_DOWN_Y)
  }
  if (m === 'read') held(MAGNIFIER, 0)
  if (m === 'test') prop(FLASK, 1)
  if (m === 'inst' || m === 'codex') prop(BOX, 4)
  if (m === 'ship') prop(ROCKET, 1 - (t % 8 < 4 ? 0 : 1))
  if (m === 'mcp') prop(PLUG, 2)
  if (m === 'browse') prop(SCREEN, 2)
  if (m === 'plan') prop(CLIPBOARD, 2)
  if (m === 'git' || m === 'sync') prop(BRANCH, 2)
  if (m === 'skill') prop(BOOK, 2)
  if (m === 'night' || ((m === 'idle' || m === 'doze') && !FESTS[s ?? ''] && (new Date(now).getHours() >= 20 || new Date(now).getHours() < 5))) cv.sprite(MOON, (g.lo + 1) * 2, 0)
  if (m === 'web') prop(GLOBE[Math.floor(t / 3) % GLOBE.length] ?? (GLOBE[0] as Sprite), 1) // a spinning globe (2026-12-11: the one character was not seen)
  // calendar scenes when nothing is going on (crab-buddy calendar-scenes, redrawn small)
  const calm = m === 'idle' || m === 'done' || (m === 'doze' && s === 'weekend')
  const scene = Math.floor(now / SCENE_MS) % 3
  if (calm && s === 'friday') {
    if (scene === 0) cv.text(g.lo + 1, 0, '17:00', GOLD)
    if (scene === 1) cv.text(g.lo + 1, 2, '[OOO]', WHITE)
    if (scene === 2) cv.put(g.lo + 3, 0, '◍', WHITE)
  }
  if (calm && s === 'weekend') {
    if (scene === 0) { cv.sprite(SUN, (g.lo + 1) * 2, 0); cv.sprite(CHAIR, (g.lo + 4) * 2, 3) }
    if (scene === 1) cv.sprite(BALL, (g.lo + 2 + (Math.floor(t / 6) % 4)) * 2, 3 - Math.abs((t % 8) - 4) + 1)
    if (scene === 2) { cv.sprite(KITE, (g.lo + 2 + (Math.floor(t / 10) % 3)) * 2, 0); cv.put(g.lo + 4, 2, '╲', DIM) }
  }
  if (calm && s === 'sundayNight') {
    if (scene === 0) cv.text(g.lo + 1, 1, t % 40 < 20 ? '[SUN]' : '[MON]', WHITE)
    if (scene === 1) cv.text(g.lo + 1, 1, `inbox ${3 + Math.floor(t / 25) % 40}`, DIM)
    if (scene === 2) cv.text(g.lo + 1, 1, '[▮▯▯]', RED)
  }
  if (s === 'christmas') for (let x = g.lo + 1; x < g.cols - 1; x += 4) cv.put(x, 0, '•', [RED, GREEN, GOLD, BLUE][(x + Math.floor(t / 5)) % 4] ?? RED)
  if (m === 'idle' && s === 'newYear') cv.text(g.lo + 1, 0, String(new Date(now).getFullYear() + (new Date(now).getMonth() === 11 ? 1 : 0)), GOLD)
  // the worn emote's prop beside the creature, along its path (clawd emotes, things only)
  if (w.emote?.art.prop) {
    const e = w.emote.art, p = e.prop as NonNullable<EmoteArt['prop']>, secs = ((w.t - w.emote.from) * TICK) / 1000
    let k = p.path[0] ?? { t: 0, x: 0, y: 0 }
    for (let i = 1; i < p.path.length; i++) {
      const a = p.path[i - 1], b = p.path[i]
      if (a && b && secs >= a.t && secs <= b.t) { const f = b.t > a.t ? (secs - a.t) / (b.t - a.t) : 1; k = { t: secs, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f } }
      else if (b && secs > b.t) k = b
    }
    const X = boxPx(w.emote.x) + BODY_AT + 6 + w.emote.dir * (p.x + k.x)
    cv.sprite({ rows: p.rows, pal: { '#': p.color, '+': e.accent } }, Math.round(X), Math.round(GROUND + 1 - p.rows.length - k.y))
  }
  // the body: clawd's Clawd, or a skin's pixels
  const isSinging = !still && m === 'think' && thinkAct(w) === 'sing' && w.pet === 'none' && w.lift === 0 && (w.pose === 'stand' || w.pose === 'blink')
  const onBeat = Math.floor(t / BEAT) % 2 === 0
  const look: Look = still ? L0 : { ...(POSES[w.pose] ?? L0), ...(w.over ?? {}), ...(isSinging ? { eyes: 'closed' as const, arms: onBeat ? 'up' as const : 'out' as const } : {}) }
  const sway = isSinging && !onBeat ? 2 : 0 // a whole cell, so the face stays centred
  const lift = still ? 0 : clamp(w.lift, 0, MAX_LIFT)
  const tool: Sprite | null = !still && w.emote?.art.tool ? { rows: w.emote.art.tool.rows, pal: { '#': w.emote.art.tool.color, '+': w.emote.art.accent } } : still || w.pet !== 'none' ? null : funTool(w, m, fest, fa)
  const color = skin ? skin.color : fest?.outfit === 'ghost' ? GHOST : O
  // the second Clawd: the duel's rival, a festival's partner
  if (w.rival !== UNPLACED && !still) {
    let rx = w.rival, rl = 0, rtool: Sprite | null = SWORD, rc = RIVAL, facing = -1
    if (m === 'duel') {
      const p = el % 32
      rx -= p >= 16 && p < 22 ? 1 : 0
      rl = p >= 24 && p < 30 ? ([1, 2, 2, 2, 1, 0][p - 24] ?? 0) : 0
      rtool = p === 16 || p === 17 || (p >= 24 && p < 30) ? SWORD_UP : SWORD
    } else if (m === 'tennis') { rx = w.sv.rx ?? w.rival; rtool = RACKET; facing = 1; rl = el % 24 >= 21 ? 1 : 0 }
    else if (fest && fa?.partner) { const q = fa.partner(w, el, fest); rc = q.color; rtool = q.tool; rl = q.lift; facing = 1 }
    drawBody(cv, { cx: boxPx(rx) + BODY_AT + 6, y: rl, facing, look: L0, gait: 'none', walked: 0, gaze: 1, t, color: rc, isMini: false, tool: rtool })
  }
  const body: BodyIn = { cx: box + BODY_AT + 6 + sway, y: lift, facing: w.dir, look, gait: still ? 'none' : w.gait, walked: w.walked, gaze: still ? 0 : w.gaze, t, color, isMini: false, tool }
  const isLounge = !still && m === 'beach' && w.pose === 'lounge'
  const isBed = !still && m === 'doze' && w.pet === 'none' && lift === 0
  if (isBed) drawBedBack(cv, Math.round(body.cx - 6), GROUND - 4)
  const out: BodyOut = isLounge ? { top: 6, left: drawLounge(cv, box, color), w: 14 } : skin ? drawSkin(cv, skin, body) : drawBody(cv, body)
  if (isBed) drawBedFront(cv, out.left, out.top)
  if (fest?.outfit === 'mundu' && !isLounge && !isBed && !skin) drawMundu(cv, out, w.dir, look)
  const c1 = ctx(out)
  if (c1) fa?.front?.(c1)
  // hats: the nightcap in bed; crab-buddy's Christmas and New Year costume; a festival's; the moonwalker's fedora
  const festHat = fest && fa?.hat ? fa.hat(fest) : null
  const hat = isLounge ? null : isBed ? NIGHTCAP : s === 'christmas' ? SANTA_HAT : s === 'newYear' ? PARTY_HAT : festHat ?? (m === 'moonwalk' ? FEDORA : null)
  // walking or standing (2026-12-11: hidden while walking, it was rarely seen); not mid-jump or mid-trick
  const isShow = !still && m === 'think' && w.pet === 'none' && lift === 0 && look.shape === 'normal' && !look.upside && !look.sit
  if (isShow && thinkAct(w) === 'brain') drawBrain(cv, out.left, out.top, w.dir, t)
  if (isShow && thinkAct(w) === 'sing') drawSong(cv, w, g, t)
  if (isShow && !skin && thinkAct(w) === 'sing') drawMouth(cv, out.left, out.top, t)
  if (hat && !(isShow && thinkAct(w) === 'brain') && !look.upside && out.top >= 2) cv.sprite(hat, out.left + Math.round((out.w - wide(hat)) / 2), out.top - hat.rows.length, w.dir < 0)
  // minis in front (clawd: Clawd drawn over them hid them whole)
  for (const k of w.minis) {
    const moving = !still && (k.leaving || Math.abs(k.to - k.x) > 1e-6)
    drawBody(cv, { cx: boxPx(k.x) + 5, y: 0, facing: k.dir, look: L0, gait: moving ? (k.leaving ? 'run' : 'walk') : 'none', walked: k.walked, gaze: moving ? 1 : 0, t, color: k.c, isMini: true, tool: null })
  }
  cv.encode(color)
  if (still) return cv
  if (isShow && !skin && thinkAct(w) === 'sing') drawShutEyes(cv, out.left, out.top)
  if (isBed && !skin) drawShutEyes(cv, out.left, out.top, color)
  if (isLounge) for (const x of [out.left + 2, out.left + 6]) { const r = cv.cells[3], cx = Math.floor(x / 2); if (r && cx >= g.lo && cx < g.cols) r[cx] = { ch: '━', c: '#000000', bg: color } }
  const c2 = ctx(out)
  if (c2) fa?.glyphs?.(c2)
  drawSportsGlyphs(cv, w, g, m, t)
  if (m === 'beach') cv.glyph(g.cols - 2 - (Math.floor(t / 3) % Math.max(1, g.cols - g.lo - 2)), 0, t % 6 < 3 ? 'v' : '^', DIM)
  if (!fest && (m === 'idle' || m === 'doze')) drawStars(cv, g, now, t)
  // the festival is announced the first time it plays (2026-12-11), then its greeting stays in the corner
  if (m === 'fest' && w.t < w.sayUntil && w.sayText) {
    const say = [...w.sayText], width = g.cols - g.lo
    // beside the creature where it fits (a hat or a raised hand would hide letters over its head), else over it
    const right = Math.ceil(w.x + CW), left = Math.floor(w.x) - say.length
    const x = right + say.length <= g.cols ? right : left >= g.lo ? left : clamp(Math.round(headX(w) - say.length / 2), g.lo, g.cols - say.length)
    if (say.length <= width - 2) sayLine(cv, x, 0, w.sayText, WHITE)
    else sayLine(cv, g.cols - (w.t - (w.sv.sayFrom ?? w.t)), 0, w.sayText, WHITE)
  } else if (fest?.greet && showFest) sayLine(cv, g.cols - [...fest.greet].length - 1, 0, fest.greet, GOLD)
  // glyphs on top, where no pixel is: the spark, marks, particles
  if (w.spark) cv.glyph(w.spark.x, w.spark.y + (t % 6 < 3 ? 0 : 1), t % 4 < 2 ? '✦' : '✧', GOLD)
  const markRow = Math.max(0, Math.floor(Math.max(0, out.top) / 2) - 1)
  const hx = headX(w)
  if (w.mark) cv.glyph(hx, markRow, w.mark.ch, w.mark.c)
  else if (m === 'ask' && t % 8 < 6) cv.glyph(hx, markRow, '?', WHITE)
  else if (m === 'debug' || m === 'dizzy') cv.glyph(hx + (m === 'dizzy' ? (t % 4) - 2 : 0), markRow, m === 'dizzy' ? '*' : '!', m === 'dizzy' ? GOLD : '#EF9F27')
  else if ((m === 'testp' || m === 'fixed' || m === 'done') && t % 8 < 6) cv.glyph(hx, markRow, '✓', GREEN)
  else if (m === 'testf') cv.glyph(hx, markRow, '✗', RED)
  for (const p of w.parts) cv.glyph(p.x, p.y, p.ch, p.c)
  return cv
}

// --- the module ----------------------------------------------------------------------------------------------------
const Band: ClientModule<Props, State> = (props, surface) => {
  const { Box, Text } = surface.elements
  if (surface.state === undefined) {
    surface.every(TICK, () => {
      const s = surface.state
      if (!s || surface.isMotionReduced || !surface.isWindowFocused || surface.columns <= 0) return
      const g = geo(surface.columns, s.w.isFloating)
      const now = clock.now()
      step(s.w, g, now)
      const key = JSON.stringify(draw(s.w, g, season(now, s.w.force), false, now).rows())
      if (key !== s.key) surface.setState({ w: s.w, key })
    })
    surface.onPointer(e => {
      const w = surface.state?.w
      if (!w || surface.isMotionReduced) return
      // petting (crab-buddy): press the creature and it squashes flat, let go and it springs back and throws hearts
      if (e.type === 'down' && e.button === 'left' && e.x >= w.x && e.x < w.x + CW && e.y >= 1 && e.y <= 3) { w.ops = []; w.pet = 'held'; w.sleeping = false; w.lastActive = clock.now() }
      if ((e.type === 'up' || e.type === 'leave') && w.pet === 'held') {
        w.pet = 'none'
        w.ops = [beats(SPRING), fx('hearts', '', PINK, 6), fx('sparks', '', GOLD, 3)]
      }
    })
    surface.setState({ w: fresh(props, clock.now()), key: '' })
  }
  const w = surface.state?.w ?? fresh(props, clock.now())
  const now = clock.now()
  absorb(w, props, now)
  w.isFloating = Boolean((props as { isFloating?: boolean }).isFloating)
  const g = geo(Math.max(1, surface.columns), w.isFloating)
  if (w.x === UNPLACED) w.x = Math.round(g.lo + (g.hi - g.lo) * 0.6)
  const rows = draw(w, g, season(now, w.force), surface.isMotionReduced, now).rows()
  return Box({
    flexDirection: 'column',
    // an empty line of text takes no height, which lifted the whole drawing a row (floating box, where lead is 0)
    children: rows.map(r => Text({ children: [' '.repeat(r.segs.length === 0 ? Math.max(1, r.lead) : r.lead), ...r.segs.map(([txt, color, bg]) => (bg ? Text({ color, backgroundColor: bg, children: txt }) : Text({ color, children: txt })))] })),
  })
}

export default Band
