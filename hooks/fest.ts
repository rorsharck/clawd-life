// Festivals (2026-12-11): mainly Indian (every festival on India's central-government 2027 gazetted and
// restricted lists, plus the main Kerala ones), and the world's best-known ones. Each festival names an act that
// band.tsx draws. Dates: fixed-date festivals every year; Easter, Carnival and Thanksgiving computed for any year;
// moon-calendar festivals only where a date was checked (late 2026 and 2027: the Government of Keralam's 2027
// holiday notification, India's central 2027 lists, published 2026-2027 calendars). Later years need adding to DATED.

export type FestDef = { id: string; name: string; act: string; v?: string; greet?: string; india?: boolean; outfit?: 'mundu' | 'ghost' }

const F = (id: string, name: string, act: string, greet = '', v = '', india = true, outfit?: FestDef['outfit']): FestDef => ({ id, name, act, v, greet, india, outfit })
export const FESTS: Record<string, FestDef> = Object.fromEntries([
  // --- India --------------------------------------------------------------------------------------------------------
  F('republicDay', 'Republic Day', 'flag', 'Jai Hind', 'in'),
  F('independenceDay', 'Independence Day', 'flag', 'Jai Hind', 'in'),
  F('gandhiJayanti', 'Gandhi Jayanti', 'tribute', 'Gandhi Jayanti', 'charkha'),
  F('lohri', 'Lohri', 'bonfire', 'Happy Lohri'),
  F('sankranti', 'Makar Sankranti / Uttarayan / Magh Bihu', 'kite', 'Happy Sankranti'),
  F('pongal', 'Pongal', 'pot', 'Pongalo Pongal!'),
  F('basantPanchami', 'Basant Panchami', 'kite', 'Basant Panchami', 'yellow'),
  F('shivaji', 'Shivaji Jayanti', 'flag', 'Shivaji Jayanti', 'saffron'),
  F('ravidas', 'Guru Ravidas Jayanti', 'tribute', 'Ravidas Jayanti', 'garland'),
  F('dayananda', 'Swami Dayananda Saraswati Jayanti', 'tribute', '', 'garland'),
  F('shivratri', 'Maha Shivratri', 'meditate', 'Maha Shivratri', 'night'),
  F('holi', 'Holi', 'colours', 'Happy Holi'),
  F('ugadi', 'Ugadi / Gudi Padwa', 'tribute', 'Happy Ugadi', 'toran'),
  F('ramNavami', 'Ram Navami', 'tribute', 'Ram Navami', 'garland'),
  F('mahavir', 'Mahavir Jayanti', 'meditate', 'Mahavir Jayanti'),
  F('vishu', 'Vishu', 'konna', 'Vishu Ashamsakal', '', true, 'mundu'),
  F('baisakhi', 'Baisakhi', 'dance', 'Happy Baisakhi', 'dhol'),
  F('bihu', 'Rongali Bihu', 'dance', 'Happy Bihu', 'dhol'),
  F('puthandu', 'Puthandu (Tamil New Year)', 'tribute', 'Happy Puthandu', 'toran'),
  F('ambedkar', 'Ambedkar Jayanti', 'tribute', 'Ambedkar Jayanti', 'garland'),
  F('tagore', 'Rabindra Jayanti', 'tribute', 'Rabindra Jayanti', 'garland'),
  F('buddhaPurnima', 'Buddha Purnima / Vesak', 'meditate', 'Buddha Purnima', 'lotus'),
  F('muharram', 'Muharram', 'tribute', '', 'quiet'),
  F('rathYatra', 'Rath Yatra', 'rath', 'Jai Jagannath'),
  F('miladUnNabi', 'Milad-un-Nabi', 'lantern', 'Milad-un-Nabi', 'green'),
  F('parsiNavroz', 'Parsi New Year (Navroz)', 'haftsin', 'Navroz Mubarak'),
  F('rakshaBandhan', 'Raksha Bandhan', 'rakhi', 'Raksha Bandhan'),
  F('janmashtami', 'Janmashtami', 'dahi', 'Janmashtami'),
  F('ganeshChaturthi', 'Ganesh Chaturthi', 'dance', 'Ganpati Bappa!', 'modak'),
  F('onam', 'Onam', 'pookalam', 'Onashamsakal', '', true, 'mundu'),
  F('navratri', 'Navratri / Durga Puja', 'dance', 'Happy Navratri', 'dandiya'),
  F('dussehra', 'Dussehra / Vijayadashami', 'archery', 'Happy Dussehra'),
  F('valmiki', 'Valmiki Jayanti', 'tribute', 'Valmiki Jayanti', 'garland'),
  F('karwaChauth', 'Karwa Chauth', 'lantern', 'Karwa Chauth', 'sieve'),
  F('diwali', 'Diwali', 'lamps', 'Happy Diwali', 'fireworks'),
  F('chhath', 'Chhath Puja', 'chhath', 'Chhath Puja'),
  F('keralaPiravi', 'Kerala Piravi', 'pookalam', 'Kerala Piravi', '', true, 'mundu'),
  F('guruNanak', 'Guru Nanak Jayanti (Gurpurab)', 'lamps', 'Gurpurab'),
  F('tegBahadur', 'Guru Tegh Bahadur Martyrdom Day', 'tribute', '', 'quiet'),
  F('hazratAli', "Hazrat Ali's Birthday", 'lantern', '', 'green'),
  F('ramadan', 'Ramadan', 'lantern', 'Ramadan Kareem', 'crescent'),
  F('eidFitr', 'Eid al-Fitr', 'lantern', 'Eid Mubarak', 'eid'),
  F('bakrid', 'Eid al-Adha (Bakrid)', 'lantern', 'Eid Mubarak', 'eid'),
  F('goodFriday', 'Good Friday', 'tribute', '', 'quiet'),
  F('christmas', 'Christmas', 'gifts', 'Merry Christmas'),
  // --- the world ----------------------------------------------------------------------------------------------------
  F('newYear', 'New Year', 'fireworks', '', '', false),
  F('lunarNewYear', 'Lunar New Year', 'dance', 'Xin Nian Kuai Le', 'lion', false),
  F('valentine', "Valentine's Day", 'hearts', '', '', false),
  F('carnival', 'Carnival / Mardi Gras', 'dance', 'Carnaval!', 'feathers', false),
  F('stPatrick', "St Patrick's Day", 'clover', 'Slainte!', '', false),
  F('nowruz', 'Nowruz', 'haftsin', 'Nowruz Mubarak', '', false),
  F('easter', 'Easter', 'eggs', 'Happy Easter', '', false),
  F('songkran', 'Songkran', 'water', 'Songkran!', '', false),
  F('usIndependence', 'Fourth of July', 'flag', '4th of July', 'us', false),
  F('midAutumn', 'Mid-Autumn Festival', 'lantern', 'Mid-Autumn', 'full', false),
  F('roshHashanah', 'Rosh Hashanah', 'feast', 'Shana Tova', 'apple', false),
  F('halloween', 'Halloween', 'ghost', 'Boo!', '', false, 'ghost'),
  F('diaDeMuertos', 'Dia de Muertos', 'marigold', 'Dia de Muertos', '', false),
  F('thanksgiving', 'Thanksgiving', 'feast', 'Happy Thanksgiving', 'pie', false),
  F('hanukkah', 'Hanukkah', 'menorah', 'Happy Hanukkah', '', false),
].map(f => [f.id, f]))

// [id, month 1-12, day, days] every year
const YEARLY: [string, number, number, number][] = [
  ['newYear', 12, 31, 8], ['lohri', 1, 13, 1], ['sankranti', 1, 14, 1], ['pongal', 1, 14, 3], ['republicDay', 1, 26, 1],
  ['valentine', 2, 14, 1], ['shivaji', 2, 19, 1], ['stPatrick', 3, 17, 1], ['nowruz', 3, 20, 2],
  ['songkran', 4, 13, 3], ['baisakhi', 4, 13, 2], ['vishu', 4, 14, 2], ['puthandu', 4, 14, 1], ['ambedkar', 4, 14, 1], ['bihu', 4, 14, 3],
  ['tagore', 5, 9, 1], ['usIndependence', 7, 4, 1], ['independenceDay', 8, 15, 1], ['gandhiJayanti', 10, 2, 1],
  ['halloween', 10, 31, 1], ['keralaPiravi', 11, 1, 1], ['diaDeMuertos', 11, 1, 2], ['tegBahadur', 11, 24, 1], ['christmas', 12, 18, 13],
]
// [id, year, month, day, days]: moon calendars, checked for these years only
const DATED: [string, number, number, number, number][] = [
  ['hanukkah', 2026, 12, 4, 9],
  ['lunarNewYear', 2027, 2, 5, 4], ['ramadan', 2027, 2, 8, 30], ['basantPanchami', 2027, 2, 11, 1], ['ravidas', 2027, 2, 20, 1],
  ['dayananda', 2027, 3, 2, 1], ['shivratri', 2027, 3, 6, 1], ['eidFitr', 2027, 3, 10, 2], ['holi', 2027, 3, 21, 3],
  ['ugadi', 2027, 4, 7, 1], ['ramNavami', 2027, 4, 15, 1], ['mahavir', 2027, 4, 19, 1], ['bakrid', 2027, 5, 17, 2],
  ['buddhaPurnima', 2027, 5, 20, 1], ['muharram', 2027, 6, 16, 1], ['rathYatra', 2027, 7, 5, 1], ['miladUnNabi', 2027, 8, 14, 2],
  ['parsiNavroz', 2027, 8, 15, 1], ['rakshaBandhan', 2027, 8, 17, 1], ['janmashtami', 2027, 8, 25, 2], ['ganeshChaturthi', 2027, 9, 4, 3],
  ['onam', 2027, 9, 11, 4], ['midAutumn', 2027, 9, 15, 1], ['roshHashanah', 2027, 10, 1, 3], ['navratri', 2027, 10, 6, 3],
  ['dussehra', 2027, 10, 9, 2], ['valmiki', 2027, 10, 15, 1], ['karwaChauth', 2027, 10, 18, 1], ['diwali', 2027, 10, 28, 4],
  ['chhath', 2027, 11, 4, 2], ['guruNanak', 2027, 11, 14, 1], ['hazratAli', 2027, 12, 12, 1], ['hanukkah', 2027, 12, 24, 9],
]

const DAY = 86_400_000
/** Easter Sunday (Gregorian), the anonymous algorithm in Meeus, Astronomical Algorithms (1991), ch. 8. */
export function easter(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(y, month - 1, day)
}
/** Thanksgiving (US): the fourth Thursday of November. */
export function thanksgiving(y: number): Date {
  const w0 = new Date(y, 10, 1).getDay()
  return new Date(y, 10, 1 + ((4 - w0 + 7) % 7) + 21)
}

type Win = { id: string; from: Date; days: number }
function windows(y: number): Win[] {
  const out: Win[] = []
  for (const yy of [y - 1, y]) for (const [id, m, d, n] of YEARLY) out.push({ id, from: new Date(yy, m - 1, d), days: n })
  for (const [id, yy, m, d, n] of DATED) out.push({ id, from: new Date(yy, m - 1, d), days: n })
  const e = easter(y)
  out.push({ id: 'goodFriday', from: new Date(e.getTime() - 2 * DAY), days: 1 })
  out.push({ id: 'easter', from: e, days: 2 })
  out.push({ id: 'carnival', from: new Date(e.getFullYear(), e.getMonth(), e.getDate() - 50), days: 4 }) // Sat to Shrove Tuesday
  out.push({ id: 'thanksgiving', from: thanksgiving(y), days: 1 })
  return out
}
const inWin = (now: number, w: Win) => {
  const end = new Date(w.from.getFullYear(), w.from.getMonth(), w.from.getDate() + w.days).getTime()
  return now >= w.from.getTime() && now < end
}

/** Every festival on this day: Indian ones first (user: "mainly Indian festivals"). */
export function festsOn(now: number): FestDef[] {
  const ids = [...new Set(windows(new Date(now).getFullYear()).filter(w => inWin(now, w)).map(w => w.id))]
  const list = ids.map(id => FESTS[id]).filter((f): f is FestDef => Boolean(f))
  // Ramadan is a month long: shown only when nothing else is on
  const rest = list.filter(f => f.id !== 'ramadan')
  const pick = rest.length > 0 ? rest : list
  return [...pick.filter(f => f.india), ...pick.filter(f => !f.india)]
}
export const ROTATE_MS = 120_000
/** The festival shown now: a forced one (/clawd season), else today's, taking turns every two minutes. */
export function festNow(now: number, force: string): FestDef | undefined {
  if (force) return FESTS[force]
  const list = festsOn(now)
  return list.length ? list[Math.floor(now / ROTATE_MS) % list.length] : undefined
}
/** The window a festival is in now (for Hanukkah's candle count): days since its first day. */
export function dayOf(now: number, id: string): number {
  const w = windows(new Date(now).getFullYear()).find(x => x.id === id && inWin(now, x))
  return w ? Math.floor((now - w.from.getTime()) / DAY) : 0
}
export const FEST_IDS = Object.keys(FESTS)

// Where a festival is kept, for the announcement (2026-12-11: name the country unless it is a global one).
const WHERE: Record<string, string> = {
  republicDay: 'India', independenceDay: 'India', gandhiJayanti: 'India', lohri: 'Punjab, India', sankranti: 'India',
  pongal: 'Tamil Nadu, India', basantPanchami: 'India', shivaji: 'Maharashtra, India', ravidas: 'India', dayananda: 'India',
  shivratri: 'India', holi: 'India', ugadi: 'South & West India', ramNavami: 'India', mahavir: 'India', vishu: 'Kerala, India',
  baisakhi: 'Punjab, India', bihu: 'Assam, India', puthandu: 'Tamil Nadu, India', ambedkar: 'India', tagore: 'India',
  rathYatra: 'Odisha, India', parsiNavroz: 'India', rakshaBandhan: 'India', janmashtami: 'India', ganeshChaturthi: 'India',
  onam: 'Kerala, India', navratri: 'India', dussehra: 'India', valmiki: 'India', karwaChauth: 'North India', diwali: 'India',
  chhath: 'Bihar, India', keralaPiravi: 'Kerala, India', guruNanak: 'India', tegBahadur: 'India',
  lunarNewYear: 'China & East Asia', carnival: 'Brazil & beyond', stPatrick: 'Ireland', nowruz: 'Iran & Central Asia',
  songkran: 'Thailand', usIndependence: 'the USA', midAutumn: 'China & East Asia', diaDeMuertos: 'Mexico', thanksgiving: 'the USA',
}
/** What Clawd says the first time a festival plays in a session. */
export function sayOf(f: FestDef, now: number): string {
  const d = new Date(now), m = d.getMonth(), day = d.getDate()
  if (f.id === 'christmas') return day === 25 ? "It's Christmas!" : day === 24 ? "It's Christmas Eve!" : day < 24 ? 'Christmas is coming!' : 'Christmas week!'
  if (f.id === 'newYear') return m === 11 ? "It's New Year's Eve!" : day === 1 ? 'Happy New Year!' : 'New Year week!'
  const where = WHERE[f.id]
  const name = f.name.split(' / ')[0] ?? f.name
  return where ? `It's ${name} in ${where}!` : `It's ${name}!`
}
