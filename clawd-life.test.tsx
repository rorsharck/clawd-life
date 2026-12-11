import { expect, mock, test } from 'claude-code/testing'

const PROPS = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 12, bodyColumns: 100 } as never

// Nothing sits beneath the plugin: each hook here stands for the engine.
function engine(on: Parameters<Parameters<typeof test>[1]>[1], counts: { model: number }) {
  mock.clock(on, { now: new Date(2026, 11, 11, 14, 0).getTime() })
  mock.store(on)
  on('session.start', () => ({ cwd: '/p' }) as never)
  on('command.register', () => ({ value: { command: 'clawd' } }) as never)
  on('tool.call', () => ({ result: {} }) as never)
  on('model.complete', () => {
    counts.model += 1
    return { isAnswered: true, text: '{"play": null}', usage: { input_tokens: 0, output_tokens: 0 } } as never
  })
}

async function band($: Parameters<Parameters<typeof test>[1]>[0], surface: 'terminal' | 'desktop') {
  const ui = await $.ui.mount({ plugin: 'clawd-life', surface, component: 'AbovePrompt', props: PROPS })
  const el = (await ui.find({ key: 'band' })) as { props?: Record<string, unknown> } | undefined
  await ui.unmount()
  return el
}

test('the band draws the creature on the terminal, and leaves the desktop to the engine', async ($, on) => {
  const counts = { model: 0 }
  engine(on, counts)
  await $.session.start({ source: 'startup', cwd: '/p' } as never)
  const el = await band($, 'terminal')
  expect(el).toBeDefined()
  expect(String(el?.props?.module)).toContain('band.tsx')
  expect(el?.props?.height).toBe(4)
  expect((el?.props?.props as { mood?: string } | undefined)?.mood).toBe('idle')
  expect(await band($, 'desktop')).toBeUndefined()
})

test('the scene switches to reading on a Read tool call', async ($, on) => {
  const counts = { model: 0 }
  engine(on, counts)
  await $.session.start({ source: 'startup', cwd: '/p' } as never)
  await $.tool.call({ tool: 'Read', file_path: '/x' } as never)
  const el = await band($, 'terminal')
  expect((el?.props?.props as { mood?: string } | undefined)?.mood).toBe('read')
  await $.tool.call({ tool: 'Edit', file_path: '/a.ts', old_string: 'a', new_string: 'b' } as never)
  const after = await band($, 'terminal')
  expect((after?.props?.props as { mood?: string } | undefined)?.mood).toBe('build')
  expect((after?.props?.props as { isResting?: boolean } | undefined)?.isResting).toBe(true) // the tool is done
})

test('autopick is off by default, Haiku only, and a plain tool call makes no model call', async ($, on) => {
  const counts = { model: 0 }
  engine(on, counts)
  await $.session.start({ source: 'startup', cwd: '/p' } as never)
  await $.tool.call({ tool: 'Bash', command: 'ls' } as never)
  const status = await $.command.run({ command: 'clawd', args: '' } as never)
  expect(String((status as { text?: unknown }).text)).toContain('autopick: off')
  const sonnet = await $.command.run({ command: 'clawd', args: 'autopick sonnet' } as never)
  expect(String((sonnet as { text?: unknown }).text)).toContain('Haiku only')
  const demo = await $.command.run({ command: 'clawd', args: 'demo' } as never)
  if (!JSON.stringify(demo).includes('idle, wander') || !JSON.stringify(demo).includes('dance')) throw new Error('demo does not list the acts')
  const played = await $.command.run({ command: 'clawd', args: 'jump 2' } as never)
  expect(String((played as { text?: unknown }).text)).toContain('jump')
  expect(counts.model).toBe(0)
})

// The band's Client module itself, driven with a stand-in surface: every mood, cue, calendar look, a skin, minis and
// a pet, ticked by hand. A throw here would unmount the band in a session; drawing left of the band's start is a bug.
import Band, { clock, EQUATIONS, IDLE_SCENES } from './hooks/band'

type Node = { type: string; props: { children?: unknown; color?: string } }
const textOf = (n: unknown): string =>
  typeof n === 'string' ? n : Array.isArray(n) ? n.map(textOf).join('') : n && typeof n === 'object' ? textOf((n as Node).props.children) : ''

function fakeSurface(columns: number) {
  // the band reads clock.now() (mood timing, calendar); a fake clock that the ticks move on, 120 ms each
  let now = new Date(2026, 11, 15, 14, 0).getTime() // a Tuesday with no festival (fest.ts)
  const realNow = clock.now
  clock.now = () => now
  const timers: (() => void)[] = []
  let pointer: ((e: never) => void) | undefined
  let state: unknown
  const surface = {
    elements: { Box: (p: object) => ({ type: 'Box', props: p }), Text: (p: object) => ({ type: 'Text', props: p }) },
    get state() { return state },
    setState(s: unknown) { state = s },
    columns, rows: 4, beneath: [], isWindowFocused: true, isMotionReduced: false,
    every(_ms: number, fn: () => void) { timers.push(fn); return () => {} },
    onPointer(fn: (e: never) => void) { pointer = fn; return () => {} },
    onKey() { return () => {} },
    post() {},
  }
  return {
    surface,
    tick: (n: number) => { for (let i = 0; i < n; i++) { now += 120; timers.forEach(f => f()) } },
    press: (e: object) => pointer?.(e as never),
    restore: () => { clock.now = realNow },
  }
}

test('the band module animates every mood, cue and look without throwing, inside the right part', async () => {
  const COLS = 100, LO = Math.floor(COLS * 0.62)
  const f = fakeSurface(COLS)
  const base = { mood: 'idle', moodN: 0, isBusy: false, files: 0, cues: '[]', minis: '[]', skin: '', season: '' }
  let props = { ...base }
  let n = 0
  const draw = () => {
    const tree = Band(props as never, f.surface as never) as unknown as Node
    const rows = (tree.props.children as unknown[]).map(textOf)
    expect(rows.length).toBe(4)
    for (const r of rows) {
      expect([...r].length).toBeLessThanOrEqual(COLS)
      expect(/^\s*$/.test(r.slice(0, LO))).toBe(true) // nothing left of BAND_START
    }
    return rows.join('\n')
  }
  const quadrant = /[▘▝▀▖▌▞▛▗▚▐▜▄▙▟█]/u // v2: clawd's body in 2 x 2 px quadrant blocks
  expect(quadrant.test(draw())).toBe(true)
  const moods = ['idle', 'think', 'read', 'build', 'test', 'testp', 'testf', 'debug', 'dizzy', 'fixed', 'done', 'web', 'sub', 'codex', 'git', 'inst', 'browse', 'mcp', 'plan', 'skill', 'sync', 'ship', 'ask', 'comp']
  for (const mood of moods) {
    props = { ...props, mood, moodN: props.moodN + 1, isBusy: !['idle', 'done'].includes(mood), files: mood === 'build' ? 7 : props.files }
    draw(); f.tick(80); draw()
  }
  for (const kind of ['prompt', 'error', 'turnEnd', 'testPass', 'fixed']) {
    props = { ...props, cues: JSON.stringify([{ n: ++n, kind }]), files: 0 }
    draw(); f.tick(40)
  }
  const acts = ['idle', 'wander', 'run', 'hop', 'jump', 'celebrate', 'trip', 'wave', 'look', 'think', 'chase', 'peek', 'alert', 'backflip', 'dance']
  const madeSteps = [{ do: 'run', wrap: true, dir: 1 }, { do: 'pose', shape: 'squash', dur: 1 }, { do: 'mark', glyph: '?' }, { do: 'sparks', n: 5 }, { do: 'move', to: 0.2, speed: 2, arms: 'wave' }, { do: 'emote', name: 'cup', worn: { name: 'cup', title: 'a cup', accent: '#ffffff', dur: 3, tool: { rows: ['#+#', '###'], color: '#cc8844' }, prop: { rows: ['##', '##'], color: '#44aa44', x: -10, path: [{ t: 0, x: 0, y: 0 }, { t: 2, x: 4, y: 5 }] } } }]
  for (const a of acts) { props = { ...props, cues: JSON.stringify([{ n: ++n, kind: 'play', steps: [{ do: a }], times: 2 }]) }; draw(); f.tick(120) }
  props = { ...props, cues: JSON.stringify([{ n: ++n, kind: 'play', steps: madeSteps }]) }; draw(); f.tick(200); draw()
  props = { ...props, minis: JSON.stringify([{ id: 'a1', color: '#6FB3D2', isLeaving: false }, { id: 'a2', color: '#8FC96F', isLeaving: false }]) }; draw(); f.tick(60)
  props = { ...props, minis: JSON.stringify([{ id: 'a1', color: '#6FB3D2', isLeaving: true }]) }; draw(); f.tick(60)
  const octopus = { name: 'octo', title: 'octopus', color: '#649feb', accent: '#f0f0f0', normal: ['......######......', '....##########....', '...############...', '...###oo##oo###...', '....##########....', '.###.###..###.###.'], squash: ['...####oo##oo####...', '.####.###..###.####.'], legs: [1, 6, 11, 16], legLength: 1 }
  props = { ...props, skin: JSON.stringify(octopus), cues: JSON.stringify([{ n: ++n, kind: 'play', steps: [{ do: 'backflip' }, { do: 'wander' }] }]) }; draw(); f.tick(150); expect(draw()).toBeTruthy()
  props = { ...props, skin: '' }
  for (const season of ['friday', 'weekend', 'sundayNight', 'christmas', 'newYear']) {
    for (const mood of ['idle', 'done', 'build']) { props = { ...props, season, mood, moodN: props.moodN + 1, isBusy: mood === 'build' }; draw(); f.tick(60); draw() }
  }
  // petting: press on the creature, hold, let go
  const w = (f.surface.state as { w: { x: number } }).w
  f.press({ type: 'down', button: 'left', x: w.x + 3, y: 2 }); f.tick(10); draw()
  f.press({ type: 'up', button: 'left', x: w.x + 3, y: 2 }); f.tick(30); draw()
  // reduce motion: a still frame, and ticks change nothing
  f.surface.isMotionReduced = true
  const still = draw(); f.tick(20)
  expect(draw()).toBe(still)
  f.restore()
})

// --- v2 (2026-12-11): clawd's body. Cells with their colours, to find the hammer, the bricks and the body. ---
type Cell = { ch: string; c?: string; bg?: string }
function cellsOf(tree: Node): Cell[][] {
  return (tree.props.children as Node[]).map(row => {
    const out: Cell[] = []
    for (const k of row.props.children as unknown[]) {
      if (typeof k === 'string') { for (const ch of k) out.push({ ch }); continue }
      const p = (k as Node).props as { children?: unknown; color?: string; backgroundColor?: string }
      for (const ch of String(p.children)) out.push({ ch, c: p.color, bg: p.backgroundColor })
    }
    return out
  })
}
const O = '#D97757', HAMMER = ['#8E929A', '#7A4A26'], BRICKS = ['#B9B2A6', '#E24B4A', '#4A4A52', '#FFC857', '#BFE3FF', '#C8A165', '#B5532F'] // build colours the hammer lacks
const colsWith = (cells: Cell[][], rows: number[], hit: (c: string | undefined) => boolean) => {
  const xs = new Set<number>()
  for (const y of rows) (cells[y] ?? []).forEach((c, x) => { if (c.ch !== ' ' && (hit(c.c) || hit(c.bg))) xs.add(x) })
  return [...xs].sort((a, b) => a - b)
}
type W = { x: number; dir: number; ops: unknown[]; nextAt: number; shown: string }
const stateOf = (f: ReturnType<typeof fakeSurface>) => (f.surface.state as { w: W }).w

test('build: the creature does not move while hammering, the hammer touches it and the build stands by the hammer', async () => {
  const f = fakeSurface(100)
  const props = { mood: 'build', moodN: 1, isBusy: true, files: 3, cues: '[]', minis: '[]', skin: '', season: '' }
  Band(props as never, f.surface as never)
  f.tick(40) // long enough to finish a build
  const w = stateOf(f), x0 = w.x
  let downs = 0
  for (let i = 0; i < 60; i++) {
    f.tick(1)
    expect(w.x).toBe(x0)
    const cells = cellsOf(Band(props as never, f.surface as never) as unknown as Node)
    const ham = colsWith(cells, [0, 1, 2, 3], c => c !== undefined && HAMMER.includes(c))
    const bricks = colsWith(cells, [1, 2, 3], c => c !== undefined && BRICKS.includes(c))
    const body = colsWith(cells, [1, 2], c => c === O)
    expect(ham.length).toBeGreaterThan(0)
    expect(bricks.length).toBeGreaterThan(0)
    // the hammer is flush against the body (shares or touches its edge column)
    if (w.dir > 0) expect((ham[0] ?? 0) - (body[body.length - 1] ?? 0)).toBeLessThanOrEqual(1)
    else expect((body[0] ?? 0) - (ham[ham.length - 1] ?? 0)).toBeLessThanOrEqual(1)
    // hammer down (its head reaches the last row): the build starts within two cells past the hammer
    if (colsWith(cells, [3], c => c === HAMMER[0]).length > 0) {
      downs++
      const gap = w.dir > 0 ? (bricks[0] ?? 0) - (ham[ham.length - 1] ?? 0) : (ham[0] ?? 0) - (bricks[bricks.length - 1] ?? 0)
      expect(gap).toBeGreaterThan(0)
      expect(gap).toBeLessThanOrEqual(2)
    }
  }
  expect(downs).toBeGreaterThan(10)
  f.restore()
})

test('no brick is left lying around after the hammering', async () => {
  const f = fakeSurface(100)
  let props = { mood: 'build', moodN: 1, isBusy: true, files: 6, cues: '[]', minis: '[]', skin: '', season: '' }
  const draw = () => cellsOf(Band(props as never, f.surface as never) as unknown as Node)
  const bricks = () => colsWith(draw(), [0, 1, 2, 3], c => c !== undefined && BRICKS.includes(c))
  draw()
  f.tick(40)
  expect(bricks().length).toBeGreaterThan(0)
  props = { ...props, mood: 'done', moodN: 2, isBusy: false } // 'done' cuts in at once
  draw()
  f.tick(30) // past the life of the crumble bits
  expect(stateOf(f).shown).not.toBe('build')
  expect(bricks().length).toBe(0)
  f.restore()
})

for (const COLS of [40, 77, 131]) test(`nothing is ever drawn left of BAND_START (${COLS} columns), in every mood and act`, async () => {
  {
    const LO = Math.min(COLS - 9, Math.floor(COLS * 0.62))
    const f = fakeSurface(COLS)
    let props = { mood: 'idle', moodN: 0, isBusy: false, files: 9, cues: '[]', minis: JSON.stringify([{ id: 'a1', color: '#6FB3D2', isLeaving: false }]), skin: '', season: 'christmas' }
    let n = 0
    const check = () => {
      const tree = Band(props as never, f.surface as never) as unknown as Node
      for (const row of tree.props.children as Node[]) {
        const kids = row.props.children as unknown[]
        expect(typeof kids[0]).toBe('string')
        expect((kids[0] as string).length).toBeGreaterThanOrEqual(LO) // segments (and any background) start at LO
        expect(/^\s*$/.test(textOf(row).slice(0, LO))).toBe(true)
      }
    }
    const moods = ['idle', 'think', 'read', 'build', 'test', 'testp', 'testf', 'debug', 'dizzy', 'fixed', 'done', 'web', 'sub', 'codex', 'git', 'inst', 'browse', 'mcp', 'plan', 'skill', 'sync', 'ship', 'ask', 'comp']
    for (const mood of moods) { props = { ...props, mood, moodN: props.moodN + 1, isBusy: !['idle', 'done'].includes(mood) }; for (let i = 0; i < 20; i++) { f.tick(1); check() } }
    const acts = ['wander', 'run', 'hop', 'jump', 'celebrate', 'trip', 'wave', 'look', 'chase', 'peek', 'alert', 'backflip', 'dance']
    for (const a of acts) for (const dir of [-1, 1]) {
      props = { ...props, mood: 'idle', moodN: props.moodN + 1, isBusy: false, cues: JSON.stringify([{ n: ++n, kind: 'play', steps: [{ do: a, dir, to: dir < 0 ? 0 : 1 }] }]) }
      for (let i = 0; i < 45; i++) { f.tick(1); check() }
    }
    f.restore()
  }
})

test('thinking: first the brain shows above the head, later it sings an equation', async () => {
  const f = fakeSurface(60)
  const props = { mood: 'think', moodN: 1, isBusy: true, files: 0, cues: '[]', minis: '[]', skin: '', season: '', isFloating: true }
  const draw = () => cellsOf(Band(props as never, f.surface as never) as unknown as Node)
  draw()
  let brain = false, song = false
  for (let i = 0; i < 130; i++) {
    f.tick(1)
    const cells = draw()
    if (colsWith(cells, [0], c => c === '#F6A5C0').length > 0) brain = true
    if (cells.some(r => r.map(c => (c as { ch?: string }).ch ?? ' ').join('').includes('='))) song = true
  }
  expect(brain).toBe(true)
  expect(song).toBe(true)
  f.restore()
})

test('floating: all four lines keep their height, so the creature does not slide up when nothing is above it', async () => {
  const f = fakeSurface(70)
  let props = { mood: 'idle', moodN: 0, isBusy: false, cues: '[]', minis: '[]', skin: '', season: '', isFloating: true }
  const check = () => {
    const tree = Band(props as never, f.surface as never) as unknown as Node
    const lines = tree.props.children as Node[]
    expect(lines.length).toBe(4)
    for (const line of lines) expect(textOf(line).length).toBeGreaterThan(0)
  }
  check()
  for (const mood of ['idle', 'think', 'read', 'build', 'test', 'done']) {
    props = { ...props, mood, moodN: props.moodN + 1 }
    for (let i = 0; i < 60; i++) { f.tick(1); check() }
  }
  f.restore()
})

test('build: wherever it starts, the whole build is in view in the 40-column floating box', async () => {
  for (const start of [0, 8, 15, 22, 30]) {
    const f = fakeSurface(40)
    let props = { mood: 'idle', moodN: 0, isBusy: false, cues: '[]', minis: '[]', skin: '', season: '', isFloating: true }
    Band(props as never, f.surface as never)
    const w = stateOf(f) as unknown as { x: number; ops: unknown[]; nextAt: number; pileX: number; pileDir: number; buildX: number }
    w.x = start; w.ops = []; w.nextAt = 1e9
    props = { ...props, mood: 'build', moodN: 1, isBusy: true }
    for (let i = 0; i < 80; i++) { Band(props as never, f.surface as never); f.tick(1) }
    const farEnd = w.pileX + w.pileDir * 15
    expect(farEnd).toBeGreaterThanOrEqual(0)
    expect(farEnd).toBeLessThanOrEqual(79)
    expect(w.x).toBe(w.buildX)
    f.restore()
  }
})

test('walking to an edge brings it in from the other side', async () => {
  const f = fakeSurface(40)
  let props = { mood: 'idle', moodN: 0, isBusy: false, cues: '[]', minis: '[]', skin: '', season: '', isFloating: true }
  Band(props as never, f.surface as never)
  const w = stateOf(f)
  w.x = 15; w.nextAt = 1e9
  props = { ...props, cues: JSON.stringify([{ n: 1, kind: 'play', steps: [{ do: 'wander', to: 0 }] }]) }
  let left = false, right = false
  for (let i = 0; i < 200; i++) {
    Band(props as never, f.surface as never); f.tick(1)
    if (w.x < 0) left = true // off the left edge
    if (left && w.x > 20) right = true // back in on the right
  }
  expect(left).toBe(true)
  expect(right).toBe(true)
  f.restore()
})

test('singing: the whole equation is readable, wherever the creature stands', async () => {
  const cut: string[] = []
  for (let x = 0; x <= 30; x += 3) {
    const f = fakeSurface(40)
    const props = { mood: 'think', moodN: 1, isBusy: true, cues: '[]', minis: '[]', skin: '', season: '', isFloating: true }
    Band(props as never, f.surface as never)
    const w = stateOf(f) as unknown as { x: number; ops: unknown[]; t: number; thinkAt: number; thinkN: number }
    for (let n = 0; n < EQUATIONS.length; n++) {
      w.x = x; w.ops = []; w.thinkN = n; w.t = 60; w.thinkAt = 0 // inside the song's half
      const cells = cellsOf(Band(props as never, f.surface as never) as unknown as Node)
      const text = cells.map(r => r.map(c => (c as { ch?: string }).ch ?? ' ').join('')).join('\n')
      const eq = EQUATIONS[(n * 3 + Math.floor(60 / 27)) % EQUATIONS.length] ?? ''
      if (!text.includes(eq)) cut.push(`${eq} @${x}`)
    }
    f.restore()
  }
  expect(cut).toEqual([])
})

test('after a tool returns it shows that scene, then goes back to thinking with the brain or the song', async () => {
  const f = fakeSurface(40)
  let props = { mood: 'think', moodN: 1, isBusy: true, isResting: false, cues: '[]', minis: '[]', skin: '', season: '', isFloating: true }
  const draw = () => cellsOf(Band(props as never, f.surface as never) as unknown as Node)
  draw()
  f.tick(5)
  props = { ...props, mood: 'build', moodN: 2, isResting: true } // a quick command: ran and returned
  draw()
  const w = stateOf(f)
  let built = false, thought = false
  for (let i = 0; i < 200; i++) {
    f.tick(1)
    const cells = draw()
    if (w.shown === 'build') built = true
    if (built && w.shown === 'think' && (colsWith(cells, [0], c => c === '#F6A5C0').length > 0 || cells.some(r => r.map(c => (c as { ch?: string }).ch ?? ' ').join('').includes('=')))) thought = true
  }
  expect(built).toBe(true)
  expect(thought).toBe(true)
  f.restore()
})

test('idle show: every scene comes up once before the creature dozes off', async () => {
  const f = fakeSurface(40)
  const props = { mood: 'idle', moodN: 0, isBusy: false, cues: '[]', minis: '[]', skin: '', season: '', isFloating: true }
  Band(props as never, f.surface as never)
  const w = stateOf(f)
  const seen: string[] = []
  for (let i = 0; i < 1500; i++) {
    f.tick(1)
    Band(props as never, f.surface as never)
    if (w.shown !== 'idle' && w.shown !== 'doze' && seen[seen.length - 1] !== w.shown) seen.push(w.shown)
  }
  expect(seen.slice(0, IDLE_SCENES.length).sort()).toEqual([...IDLE_SCENES].sort()) // the first round: each exactly once
  f.restore()
})

test('/clawd sing: it starts singing at once, even while idle', async () => {
  const f = fakeSurface(40)
  let props = { mood: 'idle', moodN: 0, isBusy: false, cues: '[]', minis: '[]', skin: '', season: '', isFloating: true }
  const draw = () => cellsOf(Band(props as never, f.surface as never) as unknown as Node)
  draw()
  f.tick(5)
  props = { ...props, cues: JSON.stringify([{ n: 1, kind: 'sing' }]) }
  draw()
  f.tick(3)
  expect(stateOf(f).shown).toBe('think')
  expect(draw().some(r => r.map(c => (c as { ch?: string }).ch ?? ' ').join('').trim().length > 0)).toBe(true)
  let sang = 0
  for (let i = 0; i < 100; i++) { f.tick(1); if (draw().some(r => /[=≥]/.test(r.map(c => (c as { ch?: string }).ch ?? ' ').join('')))) sang++ }
  expect(sang).toBeGreaterThan(40)
  f.restore()
})

// --- 2026-12-11: idle fun scenes, the bed, festivals ----------------------------------------------------------------
import { easter, FEST_IDS, FESTS, festsOn, sayOf, thanksgiving } from './hooks/fest'

test('calendar: Easter and Thanksgiving by rule, checked dates, Indian festivals first, the announcement', async () => {
  const ymd = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()]
  expect(ymd(easter(2026))).toEqual([2026, 4, 5])
  expect(ymd(easter(2027))).toEqual([2027, 3, 28]) // India's 2027 list: Easter Sunday 28 March
  expect(ymd(thanksgiving(2027))).toEqual([2027, 11, 25])
  const on = (y: number, m: number, d: number) => festsOn(new Date(y, m - 1, d, 12).getTime()).map(f => f.id)
  expect(on(2026, 12, 11)).toEqual(['hanukkah'])
  expect(on(2026, 12, 15)).toEqual([])
  expect(on(2027, 9, 12)).toContain('onam')
  expect(on(2027, 10, 31)).toEqual(['diwali', 'halloween']) // Bhai Dooj day: Indian first
  expect(on(2027, 1, 1)).toEqual(['newYear'])
  expect(on(2027, 3, 1)).toEqual(['ramadan'])
  expect(on(2027, 3, 6)).toEqual(['shivratri']) // Ramadan gives way
  expect(sayOf(FESTS.onam!, new Date(2027, 8, 12).getTime())).toBe("It's Onam in Kerala, India!")
  expect(sayOf(FESTS.hanukkah!, new Date(2026, 11, 11).getTime())).toBe("It's Hanukkah!")
  expect(sayOf(FESTS.thanksgiving!, new Date(2027, 10, 25).getTime())).toBe("It's Thanksgiving in the USA!")
})

const scenes = ['beach', 'moonwalk', 'duel', 'chai', 'cricket', 'football', 'basketball', 'tennis', 'doze']
function stage(COLS: number) {
  const f = fakeSurface(COLS)
  const floating = COLS === 40
  const LO = floating ? 0 : Math.min(COLS - 9, Math.floor(COLS * 0.62))
  let props = { mood: 'idle', moodN: 0, isBusy: false, cues: '[]', minis: '[]', skin: '', season: '', isFloating: floating }
  let n = 0
  const check = () => {
    const tree = Band(props as never, f.surface as never) as unknown as Node
    for (const row of tree.props.children as Node[]) expect(/^\s*$/.test(textOf(row).slice(0, LO))).toBe(true)
    return tree
  }
  check() // the band counts cues from the first it sees
  const show = (name: string, season = '') => { props = { ...props, season, cues: JSON.stringify([{ n: ++n, kind: 'show', name }]) } }
  return { f, check, show }
}
for (const COLS of [40, 77]) test(`every fun scene plays without throwing and stays in the band (${COLS} columns)`, async () => {
  const { f, check, show } = stage(COLS)
  for (const name of scenes) { show(name); for (let i = 0; i < 120; i++) { f.tick(1); check(); if (i === 60) expect(stateOf(f).shown).toBe(name) } }
  f.restore()
})
const CHUNK = 12
for (const COLS of [40, 77]) for (let k = 0; k < FEST_IDS.length; k += CHUNK) test(`festival acts ${k + 1}-${Math.min(FEST_IDS.length, k + CHUNK)} play, are announced and stay in the band (${COLS} columns)`, async () => {
  const { f, check, show } = stage(COLS)
  for (const id of FEST_IDS.slice(k, k + CHUNK)) {
    show('fest', id)
    let said = false
    for (let i = 0; i < 90; i++) { f.tick(1); if (textOf(check()).includes(sayOf(FESTS[id]!, Date.now()).slice(0, 6))) said = true; if (i === 80) expect(stateOf(f).shown).toBe('fest') }
    expect(said ? id : `${id} not said`).toBe(id)
  }
  f.restore()
})

test('idle: the festival comes first in the round on a festival day, announced once', async () => {
  const f = fakeSurface(40)
  const props = { mood: 'idle', moodN: 0, isBusy: false, cues: '[]', minis: '[]', skin: '', season: 'onam', isFloating: true }
  Band(props as never, f.surface as never)
  const w = stateOf(f) as W & { said: string[] }
  const seen: string[] = []
  let says = 0
  for (let i = 0; i < 1500; i++) {
    f.tick(1)
    const text = textOf(Band(props as never, f.surface as never))
    if (text.includes("It's Onam in Kerala, India!")) says++
    if (w.shown !== 'idle' && w.shown !== 'doze' && seen[seen.length - 1] !== w.shown) seen.push(w.shown)
  }
  expect(seen[0]).toBe('fest')
  expect(new Set(seen.slice(1, IDLE_SCENES.length)).size).toBe(IDLE_SCENES.length - 1) // then fun scenes, none twice, until it sleeps
  expect(seen.filter(x => x === 'fest').length).toBe(1) // at most once per 20 min after the first
  expect(w.said.length).toBe(1)
  expect(says).toBeGreaterThan(20)
  expect(stateOf(f).shown).toBe('doze') // the bed after three minutes
})

test('asleep: a heartbeat turn and autopick do not wake it; a prompt does', async () => {
  const f = fakeSurface(40)
  let props = { mood: 'idle', moodN: 0, isBusy: false, cues: '[]', minis: '[]', skin: '', season: '', isFloating: true }
  const draw = () => Band(props as never, f.surface as never)
  draw()
  for (let i = 0; i < 1520; i++) { f.tick(1); draw() }
  expect(stateOf(f).shown).toBe('doze')
  // a cachebeat heartbeat: a turn with no prompt, ending in 'done' and a turnEnd cue; autopick plays a wave
  props = { ...props, mood: 'think', moodN: 1, isBusy: true }; draw(); f.tick(5); draw()
  props = { ...props, mood: 'done', moodN: 2, isBusy: false, cues: JSON.stringify([{ n: 1, kind: 'turnEnd' }, { n: 2, kind: 'play', steps: [{ do: 'wave' }] }]) }
  for (let i = 0; i < 60; i++) { f.tick(1); draw(); expect(stateOf(f).shown).toBe('doze') }
  expect((stateOf(f) as W & { pose: string }).pose).toBe('sleep')
  props = { ...props, mood: 'think', moodN: 3, isBusy: true, cues: JSON.stringify([{ n: 3, kind: 'prompt' }]) }
  for (let i = 0; i < 10; i++) { f.tick(1); draw() }
  expect(stateOf(f).shown).toBe('think')
  f.restore()
})

test('after a turn the moods it showed are not replayed into idle', async () => {
  const f = fakeSurface(40)
  let props = { mood: 'think', moodN: 1, isBusy: true, cues: '[]', minis: '[]', skin: '', season: '', isFloating: true }
  const draw = () => Band(props as never, f.surface as never)
  draw()
  for (const [i, mood] of ['read', 'web', 'read', 'test', 'web'].entries()) { props = { ...props, mood, moodN: 2 + i }; draw(); f.tick(2) }
  props = { ...props, mood: 'done', moodN: 9, isBusy: false }
  draw()
  for (let i = 0; i < 120; i++) { f.tick(1); draw(); expect(['read', 'web', 'test', 'think']).not.toContain(stateOf(f).shown) }
  f.restore()
})
