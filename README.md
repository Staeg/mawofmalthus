# Maw of Malthus

Eat, evolve and outlast. A bioluminescent battle of strange creatures for one to six players, right in the browser. Based on [the original design document](Maw%20of%20Malthus%20(Darwin's%20Island%202).md).

## How it plays

- Everyone starts as a Tier 1 creature. Eat to fill the bar and evolve. What you eat decides what you are likely to become.
- Every creature has favourite foods worth two or three times as much. They shine, and carry two or three gold pips. Food that doesn't suit you stays dim.
- Every creature also has a temperament: Avoiders eat on the move, Opportunists punish the wounded, Brawlers toughen up as a fight goes on, and Assassins hit hardest when unseen.
- Dying costs half your progress, but you keep your Tier.
- When anyone reaches Tier 4, death becomes permanent for everyone. The last one alive wins.

| | Desktop | Phone |
|---|---|---|
| Move | W A S D | Left thumb |
| Attack | Left click | Big button (tap to auto-aim, drag to aim) |
| Ability | Right click | Small button |
| Second ability | Space | Small button |
| Eat | Automatic. E switches it off and on | Automatic. Eat switches it off and on |
| Map, and what your creature does | Tab or M | Tap the round map |
| What your creature does, without the map | C | |

## Playing with friends

Choose **Host for friends** and send the invite link. The match runs in the host's browser tab, so that tab has to stay open. Players connect directly to each other; public relays are used only to find each other. Some strict networks (certain offices, schools and mobile carriers) block direct connections.

## Running it

```
npm install
npm run dev        # play locally
npm test           # rules, creatures, networking format, whole bot matches
npm run e2e        # real browser tests (run npm run build first)
npm run build      # type check, build, and fail if the download grows past its budget
```

`.github/workflows/pages.yml` tests, builds and publishes to GitHub Pages on every push to `main`. Turn it on once under Settings > Pages > Source: **GitHub Actions**.

## Handy addresses

- `?lab` opens the practice arena with sliders for each creature's hit stop, camera kick, shake and sparks.
- `?seed=5` fixes the island. `?as=apex` starts a solo match as any creature.
- `?net=tab&lag=120&loss=0.05` plays multiplayer between tabs of one browser with fake delay and packet loss.

## Where things are

- `src/sim` the rules, with no graphics. The host, your own prediction, the bots and the tests all run this same code.
- `src/ai` bots and wild creatures. `src/host` the match host, running in a background worker. `src/client` prediction and smoothing.
- `src/render`, `src/audio`, `src/feel` looks, sound, and how each creature's buttons feel.
- `src/net/room.ts` rooms and connections. `src/ui` menus, HUD, tutorial, practice arena.
- `scripts` bot tournaments for balance, and an autopilot that plays the real game.
