# clawd-life

Clawd, the little Claude creature, lives in the corner of your Claude Code terminal. It acts out what Claude is doing, plays games while you read, celebrates festivals from India and around the world, and goes to bed when you step away.

An unofficial community mod, not made or endorsed by Anthropic. It costs no tokens: the animation runs on the terminal's own frame clock. The only model calls are the ones you ask for (see *Costs* below).

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install clawd-life --marketplace rorsharck/clawd-life
```

Answer `y` to add the marketplace, then pick a scope (user scope keeps it in every session).

From a shell:

```
claude plugin install clawd-life --marketplace rorsharck/clawd-life
```

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `rorsharck/clawd-life`, then **Add plugin**.

## What Clawd does

**While Claude works**, a scene per kind of tool: a magnifier while reading, a hammer and a castle, car or house while editing, a flask for tests, a spinning globe for web searches, a rocket for deploys, a git branch, a plug for MCP tools, a screen for the browser, a clipboard for plans, a book for skills, mini Clawds for subagents, a question mark when Claude needs you. While thinking, its head opens on a busy brain, or it sings famous equations karaoke-style.

**While you read or type** (idle), it plays, each scene once in a shuffled round:
- lying on the beach under an umbrella while the waves come and go
- a moonwalk in a white fedora
- a sword fight with a blue Clawd
- a glass of chai
- cricket (fours, sixes, running between the wickets, or the stumps fall)
- football (dribble, shot, GOAL! or off the post)
- basketball (dribble, jump shot, swish or clank)
- tennis (a rally with the blue Clawd, with the score)

**After 3 minutes without you** it goes to bed: blanket to its chin, nightcap, eyes closed, Zs. Only you wake it (a prompt, a tool at work, a question, a click on it), not background turns.

**Sky by the hour**: a rising sun in the morning, a sunset in the evening, a moon and stars at night.

**Festivals**: about 60, mainly Indian plus the world's best known. The first time a festival plays each day, Clawd announces it ("It's Onam in Kerala, India!"; global festivals without a place), then does its act; after that the act comes back now and then, at most every 20 minutes. A few: Diwali (lights the diyas, fireworks), Holi (gets splashed with colour), Onam and Vishu (in a mundu, flower carpet, konna flowers), Dussehra (an arrow sets the effigy alight), Janmashtami (breaks the dahi handi), Rath Yatra (pulls the chariot), Pongal, Navratri dandiya, Chhath, Raksha Bandhan, Republic and Independence Day, Eid, Christmas, New Year, Lunar New Year, Easter, Halloween, Hanukkah, Songkran, Dia de Muertos, Thanksgiving and more.

Dates: fixed-date festivals work every year; Easter, Carnival and Thanksgiving are computed for any year; festivals on moon calendars (Diwali, Holi, Eid, Onam, Hanukkah, Lunar New Year and others) have checked dates for late 2026 and 2027 only, in `DATED` in `hooks/fest.ts`. Pull requests adding later years are welcome.

## Commands

```
/clawd                       what the creature is doing
/clawd help                  every command
/clawd show <beach|moonwalk|duel|chai|cricket|football|basketball|tennis|fest|doze>
/clawd season <festival>     try any festival now (/clawd season list); /clawd season auto goes back to the date
/clawd sing                  20 seconds of song
/clawd <act> [n]             play an act: wave, hop, jump, dance, backflip, ...
/clawd on | off              show or hide it
/clawd autopick [on|off]     let Haiku pick its acts while you work (off by default)
```

Click and hold Clawd to pet it (in a terminal that reports the mouse).

## Costs

The creature itself uses no tokens. Model calls happen only when you ask:
- `/clawd act|emote|skin create|change <name> <what>`: one Opus call each, to design a new act, emote or skin.
- `/clawd autopick on`: Haiku picks acts while the session is active, one small call every 10 to 60 seconds, stopping 5 minutes after the last activity.

## Notes

- Drawn for a dark terminal background (`#0C0C0C`, Windows Terminal's default).
- In fullscreen it floats at the bottom right (40 columns, the engine's limit); otherwise it uses a 4-row strip above the prompt.
- `claude plugin test .` runs its tests.

## Credits

Built on two MIT-licensed mods: the creature and its movement from [clawd](https://github.com/Probst1nator/clawd) by Steffen Probst, and the activity scenes, calendar looks and petting from [crab-buddy](https://github.com/pvjbuilds/crab-buddy) by pvjbuilds. Festival dates checked against the Government of Keralam's 2027 holiday notification, India's central 2027 holiday lists and published 2026 to 2027 calendars. MIT license, see `LICENSE`.
