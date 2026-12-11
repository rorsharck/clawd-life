// Surface module: the startup scene (laptop appears, lid opens, the creature pops up behind it, waves, then peeks
// and blinks). Time comes from the clock, so a tick redraws only when the drawn frame changes; still under
// reduce-motion and while unfocused. The creature above the prompt is ./band.tsx.
import type { ClientModule } from 'claude-code'

type Props = { mode: 'welcome' }
type State = { start: number; key: string }
type Seg = [string, string]
type Row = Seg[]

const O = '#D97757' // creature orange
const G = '#9A9A9A' // laptop grey
const TICK = 120 // ms per animation step

// --- welcome scene, 11 columns x 5 rows (quadrant blocks) ---
const NONE: Row = [['           ', G]]
const PEEK: Row = [['   ▗▄▄▄▖   ', O]]
const HEAD: Row = [['  ▐▛███▜▌  ', O]]
const HEAD_BLINK: Row = [['  ▐█████▌  ', O]]
const HEAD_WAVE: Row[] = [[['  ▐▛███▜▌▟ ', O]], [['  ▐▛███▜▌▙ ', O]]]
const LID_TOP: Row = [[' ▛▀▀▀▀▀▀▀▜ ', G]]
const LID_MID: Row = [[' ▌   ', G], ['✻', O], ['   ▐ ', G]]
const LID_BOT: Row = [[' ▙▄▄▄▄▄▄▄▟ ', G]]
const CLOSED: Row = [[' ▄▄▄▄▄▄▄▄▄ ', G]]
const BASE: Row = [['▀▀▀▀▀▀▀▀▀▀▀', G]]

function welcome(t: number): Row[] {
  if (t < 3) return [NONE, NONE, NONE, NONE, BASE]
  if (t < 6) return [NONE, NONE, NONE, CLOSED, BASE]
  if (t < 8) return [NONE, NONE, LID_TOP, LID_BOT, BASE]
  if (t < 10) return [NONE, LID_TOP, LID_MID, LID_BOT, BASE]
  if (t < 12) return [PEEK, LID_TOP, LID_MID, LID_BOT, BASE]
  if (t < 26) return [HEAD_WAVE[Math.floor(t / 3) % 2] ?? HEAD, LID_TOP, LID_MID, LID_BOT, BASE]
  return [t % 35 < 2 ? HEAD_BLINK : HEAD, LID_TOP, LID_MID, LID_BOT, BASE]
}
const WELCOME_STILL = 30

const Critter: ClientModule<Props, State> = (_props, surface) => {
  const { Box, Text } = surface.elements
  if (surface.state === undefined) {
    surface.every(TICK, () => {
      const s = surface.state
      if (!s || surface.isMotionReduced || !surface.isWindowFocused) return
      const key = JSON.stringify(welcome(Math.floor((Date.now() - s.start) / TICK)))
      if (key !== s.key) surface.setState({ ...s, key })
    })
    surface.setState({ start: Date.now(), key: '' })
  }
  const start = surface.state?.start ?? Date.now()
  const rows = welcome(surface.isMotionReduced ? WELCOME_STILL : Math.floor((Date.now() - start) / TICK))
  return Box({
    flexDirection: 'column',
    children: rows.map(r => Text({ children: r.map(([txt, color]) => Text({ color, children: txt })) })),
  })
}

export default Critter
