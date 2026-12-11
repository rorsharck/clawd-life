/** What Claude is doing, as crab-buddy's `classify` and `step` name it (a subset: the build scenes are one mood here). */
export type Mood =
  | 'idle' | 'think' | 'read' | 'build' | 'test' | 'testp' | 'testf' | 'debug' | 'dizzy' | 'fixed' | 'done'
  | 'web' | 'sub' | 'codex' | 'git' | 'inst' | 'browse' | 'mcp' | 'plan' | 'skill' | 'sync' | 'ship' | 'ask' | 'comp'

/** The band's input, kept in $.state and handed to the band's Client module as props. */
export type BandState = {
  /** The mood the last session event set (the Client adds long / doze / night by its own clock). */
  mood: Mood
  /** Counts mood changes, so a repeat of a held mood (two failures) still cuts in. */
  moodN: number
  /** A main-session turn is running. */
  isBusy: boolean
  /** The tool that set the mood has returned: Claude is thinking again, once that scene has had its time. */
  isResting?: boolean
  /** The newest cues as JSON (`Cue[]`, at most 4), each with a rising `n`. */
  cues: string
  /** Running subagents as JSON (`MiniInfo[]`). */
  minis: string
  /** The skin worn as JSON (`SkinArt`), or '' for the creature's own body. */
  skin: string
  /** A calendar look forced by /clawd season, or '' to follow the local date. */
  season: string
}

/** One step of an act: clawd's `Step` format (clawd-sim.ts), checked by looks.ts `routineFrom`. */
export type ActStep = {
  do: string
  to?: number
  dir?: number
  n?: number
  height?: number
  dur?: number
  arms?: string
  eyes?: string
  shape?: string
  look?: number
  up?: boolean
  sit?: boolean
  glyph?: string
  sparks?: boolean
  wrap?: boolean
  speed?: 'walk' | 'run' | number
  ease?: boolean
  name?: string
  /** emote steps: the emote found under `name` when the act was played. */
  worn?: EmoteArt
  /** play steps: the steps of the act found under `name` when the act was played. */
  inner?: ActStep[]
}

/** A made act, kept in $.store under `act:<name>`. */
export type Routine = { name: string; title: string; steps: ActStep[]; made?: string }

/** Pixel rows: `#` the colour, `+` the accent, anything else empty. */
export type PropArt = { rows: string[]; color: string; x: number; path: { t: number; x: number; y: number }[] }
export type ToolArt = { rows: string[]; color: string }

/** An emote: a thing held (tool) or set beside the creature (prop) for `dur` seconds. Body-changing emotes are not carried over. */
export type EmoteArt = { name: string; title: string; accent: string; dur: number; prop: PropArt | null; tool: ToolArt | null; made?: string }

/** A skin: a body in pixel rows (`#` body, `o` eye, `+` accent) drawn in sextants in place of the creature. */
export type SkinArt = {
  name: string
  title: string
  color: string
  accent: string
  normal: string[]
  squash: string[]
  legs: number[]
  legLength: number
  made?: string
}

/** Something the band should act on once. */
export type Cue = {
  n: number
  kind: 'prompt' | 'error' | 'turnEnd' | 'testPass' | 'fixed' | 'play' | 'emote' | 'sing' | 'show'
  /** for 'show': the scene to play (beach, moonwalk, duel, chai, cricket, fest, doze) */
  name?: string
  steps?: ActStep[]
  emote?: EmoteArt
  times?: number
}

export type MiniInfo = { id: string; color: string; isLeaving: boolean }

declare module 'claude-code' {
  interface PluginState {
    'clawd-life': {
      /** Everything the band above the prompt draws from. */
      band: BandState
      /** /clawd on|off (also kept in $.store). */
      isOn: boolean
    }
  }
}
