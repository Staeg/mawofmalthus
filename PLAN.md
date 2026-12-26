# Maw of Malthus: implementation plan

Technomagical version, playable on GitHub Pages at `https://staeg.github.io/mawofmalthus/`, solo or with up to 6 players.

Items marked **[proposed]** are my additions where the design doc was silent. All numbers are starting points for playtesting.

## 1. Decisions

| Topic | Decision |
|---|---|
| View | Stylized 3D under a tilted overhead camera |
| Mood | Bioluminescent dark |
| Devices | Desktop and phones |
| Multiplayer | Peer-to-peer, one player hosts, friends join by link or code |
| Players | Up to 6, bots fill empty slots |
| Single player | Same match against bots, plus tutorial and practice arena |
| Controls | WASD, mouse aim, left click, right click, Space, E. Touch equivalents on phones |
| Roster | 16 creatures: the doc's 14 plus Greed (Tier 3) and Zero (Tier 4) |
| Evolution | You become what you eat |
| Death before Tier 4 | Lose half your progress, respawn as the same creature |
| Win | Once anyone reaches Tier 4, respawns stop. Last one standing wins |
| Pace | 10-15 minute matches, 5-8 second even fights |
| Vision | Line of sight plus fog |
| Map | Generated from a seed |
| Audio | Synthesized in code |

## 2. Tech stack

| Part | Choice | Why |
|---|---|---|
| Language, build | TypeScript, Vite | Fast iteration, static output for Pages |
| Rendering | Three.js `WebGLRenderer` with custom shaders | 138 KB gzipped in my test bundle, against 235 KB for the WebGPU renderer. WebGL 2 also runs on older phones |
| Simulation | Own plain TypeScript, no physics engine | Movement and hits are circles, arcs and capsules. Own code is smaller, predictable and tunable per creature |
| Networking | WebRTC through Trystero | 59 KB gzipped. Uses public relays only to introduce players, so there is no server to run |
| Audio | Web Audio | No audio files |
| Interface | HTML and CSS over the canvas | Sharp text, accessible, no framework needed |
| Tests | Vitest, Playwright | Rules tests, and real multi-browser matches |

An engine such as Godot or Unity would add a multi-megabyte download before the first frame, which conflicts with the loading goal.

### Structure

```
src/
  sim/        rules only: no rendering, DOM or network
    creatures/  one file per Tier: stats, attack, abilities
    neutrals.ts, map.ts, world.ts, actor.ts
  host/       runs a match in a Web Worker, packs snapshots
  client/     prediction, smoothing
  feel/       one feel profile per creature: timing, camera, sound, haptics
  render/     terrain, creatures, light, fog, effects
  audio/      synth voices, spatial mixing
  net/        rooms and channels
  ai/         bots and neutral behavior
  input/      keyboard and mouse, touch, buffering
  ui/         menu, lobby, HUD, tutorial, feel lab
tests/        rules, creatures, whole matches
e2e/          real browser tests
scripts/      bot tournaments, autopilot player
```

`sim/` never imports from the other folders. That lets the same code run in the host, in each client's prediction, in bot tournaments and in tests.

## 3. Responsiveness

This is the top priority, so it's built first and has its own approval gate.

### Rules for every button

1. **Something happens on the next frame.** Pose, sound and light react to the press immediately, including during wind-ups. Nothing waits for the network.
2. **Presses are never lost.** A press up to 120 ms early is buffered and fires as soon as it can.
3. **Failure has feedback.** A press on cooldown gives a distinct dry click and a twitch.
4. **Impact is separate from the swing.** Hits add a brief freeze of the attacker and target visuals, a flash, recoil and directional camera kick. The simulation itself never pauses.
5. **Wind-ups feel powerful, not laggy.** They start instantly, build visibly and audibly, and have a clear release.
6. **Movement has character.** Acceleration, turn rate, stopping distance and gait differ per creature.

### Keeping it responsive online

- The simulation runs at 30 ticks per second. Rendering runs at the display's rate and interpolates.
- Your creature is predicted locally with the same code the host runs. Corrections are blended, not snapped.
- Other creatures are shown about 100 ms in the past for smooth motion.
- The host rewinds targets up to 233 ms (7 ticks) when judging a hit, so what you hit on screen counts.
- Hit sparks play at once. Damage and kills wait for the host.
- The host's simulation runs in a Web Worker, so heavy rendering doesn't stall everyone else.

### Creature feel sheet

| Creature | Movement | Left click | Right click | Space |
|---|---|---|---|---|
| **T1 Collector** | Loose, lurching steps | Two-beat rake: dry scrape, then snap | **Scalp**: hold over a corpse, thread pulls taut, then rips free | Straw-limbed stumble dodge |
| **T1 Traveler** | Quick, twitchy | Very fast double nip, tiny recoil | **Blink**: instant vanish, afterimage, inward pop on arrival | Ringing bark that exposes creatures nearby. The landing spot always shows |
| **T1 Splitter** | Slides, slow to stop | Wet slap that stretches and rebounds | **Split**: body squeezes, then pops in two | Flattens into a puddle, slippery and low |
| **T1 Marker** | Skitters, instant turns | Pincer clack, crisp and metallic | **Mark**: eye snaps to target, lens click, tether hum | Sidestep scuttle |
| **T2 Crimson** | Heavy gallop, wide turns | Four-hit drumming combo | **Frenzy**: heartbeat wind-up, screen reddens, roar | Rearing trample |
| **T2 Ochre** | Weightless skitter | Silent needle stab | **Plant eye**: soft press, then the area blooms into view | Leap toward the planted eye nearest your aim |
| **T2 Turquoise** | Continuous S-curve glide | Quick bite with venom fizz | **Tail jab**: coil tightens, whip-crack release | Coil and spring backwards |
| **T2 Onyx** | Swooping, banks in turns | Clean, thin blade slice | **Execute**: rising shriek, then a near-instant line dash | Wingbeat that reveals the wounded |
| **T3 Pride** | Hovering, precise | Hoof-spark, weak | **Beam**: hum builds, continuous push-back while held | Static burst that shoves melee away |
| **T3 Envy** | Smooth, too calm | Mirrored left-right strikes | Stolen ability A, with its original feel plus an echo | Stolen ability B |
| **T3 Sloth** | Ponderous, ground shakes | **Cleave**: heavier the longer you waited, from thud to earthquake | Brace: stone locks, reduces damage | One slow, unstoppable step |
| **T3 Greed** | Low and hoarding, faster near its nest | Grabbing swipe that drags the target | **Hoard**: hook a corpse and haul it, chain tension | Lay a snare from the hoard |
| **T4 Apex** | Accelerates with food | Scythe sweep: near-silent, then everything splits | **Global teleport**: world dims, heartbeat, tear | Lunge |
| **T4 Omega** | Drifts, never turns | Pulse from its faces | **Radiation burst**: map-placed mark, countdown tone, white-out | Phase shift |
| **T4 Ultimate** | Spreads instead of walking | Tentacle slam from the nearest claimed ground | **Sprout**: ground bulges, tentacle erupts | Move the core through claimed ground |
| **T4 Zero** | Floating, masks orbit | Chorus lash from every nearby mask | **Possess**: snap into any puppet, view and all | Command puppets to converge |

Abilities not in the doc are **[proposed]**: most Space moves, plus extra attacks where a creature had only one button. Passive traits from the doc, such as Marker's speed, Onyx's wound sense and Omega's map-wide damage, stay passive.

### The feel lab

A page at `/?lab` with a dummy, a moving target and live sliders for every feel value. It can simulate 0-200 ms of delay and packet loss, and can export the tuned values as JSON to paste back into the project. This is how you direct the feel without editing code.

### Phone controls

- Left thumb: floating movement stick.
- Right thumb: attack button. Tap aims at the nearest target, drag aims manually.
- Ability buttons use the same tap or drag rule. Eating is automatic; the Eat button switches it off and on.
- Modest aim assist on touch only.
- Vibration on Android. iPhone browsers don't offer vibration to web pages, so sound and visuals must carry the impact there.

## 4. Graphics and loading

### Budgets

| Measure | Target |
|---|---|
| Menu interactive | Under 400 KB downloaded |
| Whole game | Under 1 MB downloaded |
| Start to playing solo | Under 3 seconds on a mid-range phone on 4G |
| Frame rate | 60 fps on integrated graphics, 60 with a floor of 30 on mid-range phones |

The build fails if a size budget is exceeded.

### How it looks good for so little

- **Everything is generated.** Creature bodies, plants, rocks and terrain come from code, so there are no models or textures to download. World generation runs in a worker while you read the lobby.
- **Procedural animation.** Legs plant with inverse kinematics, tails and tentacles use springs, and bodies lean, squash and recoil. Motion responds to exact input, which canned animations can't do.
- **Cheap light.** Every glowing object paints into one low-resolution light map that the world samples. Dozens of glows cost about the same as a few.
- **Signature surfaces.** Rim light, inner glow and drifting circuit-like runes. Each Tier 2-4 color name becomes its creature's palette.
- **Depth.** Layered mist, height fog, wind in the foliage and half-resolution bloom.
- **Biome identities.** Jungle: teal canopy and glowing spores. Mountain: violet crystal and wind. Desert: amber glass sand, with oases visible as distant glows.

Three quality levels adjust automatically to measured frame time by changing resolution, bloom, foliage density and shadows. Gameplay information, such as telegraphs and tracks, never changes with quality.

Readability check: each creature must be recognizable from its silhouette alone at phone size. Status is never shown by color alone, and there are settings for reduced shake and flashes.

## 5. Game rules

### Evolution: you become what you eat **[proposed detail]**

All food carries one of four essences, taken from the doc's nutrition categories:

| Essence | Main source | Tier 2 | Tier 3 | Tier 4 |
|---|---|---|---|---|
| **Flesh** | Fresh kills | Crimson | Envy | Apex |
| **Bloom** | Fruit and plants | Ochre | Sloth | Ultimate |
| **Spark** | Damage dealt, energy creatures | Turquoise | Pride | Omega |
| **Rot** | Old corpses | Onyx | Greed | Zero |

- Each option starts at 10%. The remaining 60% is shared according to your diet, so a pure diet gives 70%.
- The HUD shows a four-part ring of your current leaning.
- Essence resets when you evolve.
- Your starting Tier 1 creature is random, avoiding duplicates until all four are used.
- Evolving takes 2 seconds, during which you're vulnerable and visible.

### Progress and combat

| | Tier 1 | Tier 2 | Tier 3 | Tier 4 |
|---|---|---|---|---|
| Health | 100 | 160 | 240 | 600 |
| Nutrition to evolve | 100 | 220 | 400 | none |
| Target time in Tier | 3-3.5 min | 3-4 min | 3-4 min | 2-4 min finale |

- Same-Tier fights take about 6 landed hits. Two coordinated players should threaten someone one Tier up.
- Player kills give more nutrition than neutrals, aiming for the doc's 1:3 PvP to PvE split.
- Collector scalps give small permanent bonuses by victim type, up to 5, and last through evolution.
- Springs heal slowly and leave you exposed.

### Finale

- When someone reaches Tier 4, the world changes for everyone: light, sound and an announcement.
- Others can still evolve, so several Tier 4s are possible.
- **[proposed]** If nobody is Tier 4 by minute 12, all food becomes richer. If the match is still going at minute 16, a maw opens and slowly consumes the map from the edges. This prevents stalemates and hiding.
- Eliminated players can spectate. Solo, you can watch, restart or leave.

### New creatures **[proposed]**

**Greed (Hoarder), Tier 3.** Many-armed crab-dragon. Its nest forms where it drops its first corpse. Each stored corpse strengthens it near the nest and supplies snares. The corpses hold real nutrition, so others are tempted to raid it. Weak away from home.

**Zero (Hive Choir), Tier 4.** A halo of floating masks. All neutrals become its puppets, marked with a mask. It can jump into any of them, but its real body stays behind and is fragile. Eating makes more and stronger puppets. The counter is finding the body, and clearing neutrals weakens it.

### Neutrals **[proposed reskins, keeping the doc's behaviors]**

| Tier | Creatures |
|---|---|
| 0, harmless | **Flicker** (newt: quick, dies if surprised), **Geode** (crab: slow, tough), **Wisp** (bird: airborne, hard to catch) |
| 1, may fight back | **Mites** (rats: scatter when several die), **Monolith** (turtle: seals up if not killed fast), **Watcher** (ape: hard to sneak up on) |
| 2, dangerous | **Lurker** (panther: ambusher), **Coil** (constrictor: surrounds you), **Furnace** (bear: enrages) |
| 3, usually fatal | **Fixator** (sabertooth: locks onto lowest health), **Reclaimer** (condor: snatches prey to a lootable nest), **Ram** (mammoth: charges and can't stop) |

### World

- One map of roughly 160 by 160 meters, generated from a shared seed: jungle, mountain and desert around a central river.
- Jungle has very short sight lines. The mountain has a rich objective on top, slow to climb and fast to descend. The desert is open, with contested oases.
- Fair starts are checked: every spawn has similar access to food and water, or the seed is rerolled.
- **Clues:** tracks fade over 45 seconds and show direction and creature type. Corpses go through fresh, old and bones. Fights and special abilities can be heard through fog, with direction.
- Rare spawns: the mutagen (swap to another creature of your Tier) and an elusive, very nutritious neutral.

## 6. Multiplayer

1. The host presses Create and gets a link and short code.
2. Friends open it. The lobby shows players, connection quality and bot settings.
3. The host's browser runs the real match. Clients send inputs and receive snapshots 20 times a second.

- **Two channels.** Lobby and events use Trystero's reliable channel. Inputs and snapshots use an extra unordered channel without resends, so one lost packet doesn't delay the rest. It is opened by number on both sides, and was confirmed carrying snapshots over a real relay-introduced connection.
- **Hidden means hidden.** Clients are only sent creatures they can see. This also cuts traffic.
- **Upload:** about 0.36 Mbit/s for a host with 5 friends, measured in simulation.
- **Dropped player:** a bot takes over, and they can rejoin with the same link.
- **Host leaves:** the match ends with a clear message. A desktop host is recommended in the lobby, because phones suspend background tabs.

**Known limit:** direct connections fail on some strict networks, such as certain offices and mobile carriers. The fix is a relay (TURN), whose secret key can't live on a static page. If your group hits this, the add-on is one small Cloudflare Worker that issues temporary credentials. Cloudflare lists 1,000 GB free per month. I'd leave it out until it's needed.

## 7. Bots

- Bots produce the same inputs as a person and follow the same rules and vision.
- They weigh goals: eat, hunt, flee, heal, contest an objective, evolve. Each creature adds its own habits, such as Ochre placing eyes or Sloth waiting before a strike.
- Three difficulties change reaction time, aim and planning, never health or damage.
- Bots also play full matches without graphics for balance testing.

## 8. Build phases

**Status, 26 December 2026:** the code for all eight phases is written. What automated checks could cover has been checked on one Windows computer. Still open, because they need people or other devices:

- Your verdict on feel and looks (the **You** gates in phases 1, 2, 5 and 6). `?lab` has the sliders.
- Real phones. Touch controls and layout were only tested with an emulated phone.
- Players on different networks. Three separate browsers did connect through the public relays, but from the same computer.
- Deployment to GitHub Pages.

Each phase ends playable and deployed. Phases marked **You** need your hands on it before moving on.

### Phase 0: Foundation
Project setup, tests, size checks, automatic Pages deployment.
**Done when:** a test scene loads from the Pages address on a computer and a phone.

### Phase 1: Feel, one arena **(You)**
Collector, Traveler, Splitter and Marker with real movement, attacks, abilities, animation, sound and touch controls. Feel lab, dummy and one simple neutral.
**Done when:** with the interface hidden and sound on, you can tell the four apart just by pressing buttons, and you're happy with each. Input shows a visible response on the next rendered frame.

### Phase 2: Look **(You)**
Light map, fog and line of sight, terrain, foliage, bloom, quality scaling, one finished piece of each biome.
**Done when:** you approve the look, and the size and frame-rate budgets hold on a real phone.

### Phase 3: Multiplayer core
Rooms, prediction, snapshots, hit rewind, rejoin. It comes before more content because it constrains how every ability is written.
**Done when:** 3 real devices on at least 2 networks finish a session, and the Tier 1 creatures still feel good at 100 ms simulated delay.

### Phase 4: The full loop
Map generation, all neutrals, eating, essences, evolution, corpses, tracks, springs, death and respawn, bots. Tier 2 creatures.
**Done when:** a solo match runs from Tier 1 to Tier 2 and beyond with bots, and is fun without explanation.

### Phase 5: Tier 3 **(You)**
Pride, Envy, Sloth and Greed. Envy comes last because it reuses everyone's abilities.
**Done when:** each passes the phase 1 feel test, including online.

### Phase 6: Tier 4 and the finale **(You)**
Apex, Omega, Ultimate and Zero, permanent death, spectating, victory.
**Done when:** a 3-person online match plays start to finish.

### Phase 7: Onboarding and balance
Tutorial (about 3 minutes), practice arena with every creature, bot difficulties, settings, large batches of bot matches.
**Done when:** average matches last 10-15 minutes, and no creature's win rate is far from its Tier's average.

### Phase 8: Release polish
Device testing, accessibility, connection error messages, loading, credits.
**Done when:** first-time players on a computer and a phone can join a friend's link and play without help.

## 9. Testing

- **Rules:** unit tests for each ability, evolution odds, death and win conditions.
- **Consistency:** the same seed and inputs give the same match in the same browser.
- **Online:** automated matches with 3 and 6 browser windows, under added delay and loss.
- **Performance:** a fixed busy scene, with frame time and download size tracked for each build.
- **Feel and beauty:** only people can judge these, hence the **You** gates.

## 10. Main risks

| Risk | Response |
|---|---|
| Feel is good solo but not online | Multiplayer lands in phase 3, before most creatures. The lab simulates delay from phase 1 |
| Phones can't handle the visuals | Real-phone check in phase 2, before the art spreads across 16 creatures |
| Ultimate covering the map is costly to draw and send | Store claimed ground as a coarse grid and send only changes |
| Envy multiplies ability combinations | Abilities are self-contained from phase 1, with tests running each one on Envy |
| 16 creatures can't be balanced by hand | Bot tournaments from phase 4 |
| Public relays change or fail | Networking sits behind one small interface, so Trystero can switch to another relay network |

## 11. Needed from you

1. **Turn on GitHub Pages:** in the repository, Settings, Pages, set Source to GitHub Actions. On a free GitHub account the repository must be public.
2. **Branch name:** your local branch is `master` with no commits. I'd rename it to `main` and deploy from there.
3. **Phones to test on:** which models do you and your friends have?
4. **Corrections** to anything marked **[proposed]**, especially the essence table, Greed, Zero and the minute-16 maw.
