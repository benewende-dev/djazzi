// The « Créer un jeu » skill (30/11/2026): how the agent makes a complete,
// high-end game with the `djazzi-game` server, then improves it turn by turn
// as the user asks. The founder asked for « jeux triple A, haut de gamme,
// guerre, aventure… que l'utilisateur peut créer, peaufiner, améliorer au fur
// et à mesure ». What one agent can make is a polished indie game with a
// high-end look; the skill says so plainly instead of promising a studio.

export const GAME_SERVER_NAME = 'djazzi-game';
export const GAME_SKILL_DIR = 'djazzi-game';

export const GAME_SKILL = `---
name: Create a game
description: Make a complete, polished video game and keep improving it with the user — a war or shooter game, a 3D action or adventure game, exploration, a platformer, a 2D adventure, a racing game, a top-down RPG, an arcade game, for the browser, phones, Windows, Linux or macOS, in any art style. Playtest it, version every change, export it and publish it to itch.io. Load whenever the user asks for a game, a level, a game mechanic, or a change to a game they already have.
tools: [listMcpTools, executeMcpTool, file-readText, file-editText, file-writeText, file-list, file-copy]
---

# Create a game

The \`${GAME_SERVER_NAME}\` MCP server, through \`executeMcpTool\`, does what file tools cannot: start from a template that already plays well, version every change, fetch CC0 assets, play the game headless, make sounds, export and publish. Read each tool's schema with \`listMcpTools\` before the first call.

## What to promise

A complete game with a high-end look: real lighting and shadows, post-processing, physics, smart enemies, menus, settings, sound, touch and gamepad controls, one or more polished levels, then more levels and features each time the user asks. Never promise the size of a studio production (hundreds of hours, motion-captured cinematics, online multiplayer servers): say what this version contains and what the next ones can add.

Never recreate an existing game, its name, characters, levels, music or look, even renamed; build an original game in the same genre instead. War games are fiction: invented factions and places, no real current conflict, no real person, no glorified atrocity.

## Pick the template

| The user wants | Template | Why |
|---|---|---|
| War, shooter, tactical, survival, 3D action, a game for the browser and phones | \`three-action\` | three.js, Rapier physics, animated soldiers (motion-captured walk, run, sprint, aim up and down, reload, hit, death), photographed concrete and sand, shoulder and first-person camera, hitscan weapon, enemies that see, alert each other and take cover, post-processing, touch and gamepad |
| Exploration, cosy or story game, anime, manga or cartoon look, slice of life, a game for the browser and phones | \`three-anime\` | three.js with toon shading in three flat tones, ink outlines, a wet street that reflects, rain with ripples, grass in the wind, painted sky and clouds that turn to night, bloom and depth of field; a third-person heroine, things to find (lost kittens) before a clock runs out, touch and gamepad |
| Platformer, metroidvania, 2D adventure, top-down RPG or shooter, arcade, puzzle | \`phaser-adventure\` | Phaser, precise jump (coyote time, buffer, variable height), dash, enemies, checkpoints, parallax, levels written as text |
| 3D adventure or exploration meant for Windows, Linux or macOS downloads | \`godot-adventure\` | Godot 4, Forward+ rendering with volumetric fog, exports to every desktop and the web |
| Racing, flying, sports | \`three-action\` | replace player.js with a vehicle on Rapier (raycast wheels), keep render.js, ui.js, audio.js |

Unity and Unreal: you can write a project's scripts, but the user builds it on their own computer. Say so before starting.

## The first version

1. **Brief** in \`DESIGN.md\` at the game's root, before code: pitch in one sentence, three pillars, the core loop (what the player does every 30 seconds), controls (keyboard, touch, gamepad), art direction in the style the user wants (photoreal, low poly, cartoon, pixel art, ink, anything), the first level, progression, sound. Ask at most two questions, only for what changes the game (genre, platform, style); choose the rest and say what you chose.
2. **game_new** with the template, a slug and the title.
3. **Vertical slice**: one level that is fun from start to end, before any second level. Shape the world, the hero, the enemies and the goal to the brief.
4. **Look**: \`game_assets\` for an HDR sky that lights the scene, PBR textures for the ground and walls, glTF models for props; 1k for web and phones, 2k for desktop exports. In \`three-action\`, a downloaded texture replaces a surface by naming its folder in \`game.json\` \`surfaces\` (\`"ground": "assets/textures/<id>"\`). Tune \`game.json\` (\`look\`: sun, fog, bloom, palette). Original pictures (cover, menu art, a character's face) can come from the image tools of \`djazzi-media\`.
5. **Sound**: \`game_sound\` for every action the player does (shoot, jump, hit, pick up, step, win, lose) and one ambience; write them into the game's \`assets/sounds/\` and declare them in \`game.json\` → \`sounds\`.
6. **Playtest** with \`game_playtest\` on desktop, then with \`phone: true\`, with steps that actually play (move, jump, shoot). A game whose \`window.__game\` has a \`drill\` (three-action) is also hit at mid-play: a drill error is a bug in how enemies react to hits. Fix every error, missing file and blank screenshot, look at the screenshots, and play again until it is clean.
7. **game_version** with what this version contains, then show the user: what they can play now, where (the app opens at its own address), and two or three concrete ideas for the next version.

## Every next request

One request, one version: read \`DESIGN.md\` and \`CHANGELOG.md\`, change only what was asked, playtest, then \`game_version\` with the change in the user's words. A small ask is a small edit, never a rewrite. If the user dislikes a change, \`game_versions\` then \`game_restore\`: nothing is lost. Keep \`DESIGN.md\` true as the game grows.

## Where things live

- \`three-action\` (\`apps/<slug>/dist/\`): \`src/world.js\` the level, \`src/player.js\` movement and camera, \`src/combat.js\` the weapon (\`WEAPON\`) and enemies (\`ENEMY\`, their senses and tactics), everything an enemy does when a bullet hits it goes in \`hurtEnemy\` (the playtest's drill hits every enemy through it at mid-play: keep \`drill\` working, and give every new field an enemy needs its starting value in \`spawnEnemy\`), \`src/render.js\` lighting, post-processing and quality presets, \`src/characters.js\` the soldiers (\`vendor/characters/soldier.glb\`, Quaternius CC0: the animations it keeps are listed in \`clipsOf\`; tint them with \`makeSoldier\` colours, give a faction its own gear there; the full library of 46 clips, same skeleton (swim, drive, sit, punch, sword, roll…), is in the instance at \`/opt/djazzi-game/library/AnimationLibrary_Godot_Standard.glb\`: copy it into \`dist/vendor/characters/\` only if the game needs those clips, and play them on a soldier's \`mixer\`), \`src/fx.js\` effects, \`src/audio.js\` sounds, \`src/ui.js\` menus and HUD, \`game.json\` the look. Other three.js add-ons are in the instance at \`/opt/djazzi-game/vendor/three/addons/\`: copy the ones you need into \`dist/vendor/three/addons/\`.
- \`three-anime\` (\`apps/<slug>/dist/\`): \`src/world.js\` the street (buildings, signs, props, where things can hide: \`spots\`, what blocks the way: \`collide\`), \`src/toon.js\` the look every object shares (\`toon\` materials, \`part\` with an ink outline), \`src/render.js\` sky, clouds, light, the fall of night (\`setDusk\`), post-processing and quality presets, \`src/rain.js\` the rain, \`src/girl.js\` the heroine drawn in simple shapes (\`COLORS\`; a glTF character can replace her with the same \`pose\`), \`src/cats.js\` what the player looks for and how it follows her, \`src/player.js\` movement and the shoulder camera, \`src/main.js\` the rules, \`game.json\` \`rules\` (how many, how many seconds) and \`look\` (sky, fog, walls, bloom, outlines). The heroine and the kittens are original; keep any new character original too.
- \`phaser-adventure\` (\`apps/<slug>/dist/\`): \`src/levels.js\` levels as text (one character per 16-pixel tile), \`TUNE\` in \`src/main.js\` for the feel of the controls, \`src/art.js\` the pixel art drawn by code (a picture declared in \`game.json\` → \`images\` replaces a drawing).
- \`godot-adventure\` (\`games/<slug>/\`): \`scripts/world.gd\`, \`player.gd\`, \`guardian.gd\`, \`hud.gd\`, \`game.gd\`. Play it in the browser with \`game_export\` target \`godot-web\`, then \`game_playtest\` on its folder \`exports/games/<slug>/godot-web\`.

Engines are inside each game (\`vendor/\`): never load a script from another website, so the game works offline and on itch.io.

## Genre recipes

- **War / shooter**: cover everywhere the player fights, enemies that flank and suppress, readable hit feedback (hit marker, blood or sparks, sound), ammo and reload tension, an objective beyond « kill all » (hold a point, escort, sabotage), a calm moment between fights.
- **Adventure / exploration**: a landmark visible from the start, a reason to go there, secrets off the main path, light combat or puzzles, a map or compass if the world is large, checkpoints.
- **Platformer**: one new idea per level, introduced safely then combined, generous coyote time, deaths that cost seconds not minutes, collectibles that reward exploration.
- **RPG**: stats that visibly change the game, loot with clear comparisons, a short main quest before side quests, saving in \`localStorage\` (wrapped in try/catch).
- **Racing**: a sense of speed (field of view, motion lines, camera shake), drift that feels good, rivals that rubber-band gently, a ghost of the best lap.

## Quality checklist before showing a version

- Feel: every action has an animation, a sound and an effect; camera smoothing; screen shake and hit-stop used sparingly.
- Screens: loading, menu, pause, settings (quality, volume, sensitivity, invert), win and lose, all in the user's language.
- Controls: keyboard (ZQSD and WASD both work, by physical key), mouse, touch on phones, gamepad.
- Performance: instancing for repeated props, shadows and pixel ratio follow the quality setting, phones start at medium quality, 1k textures on the web. The playtest's fps is software rendering: compare versions with it, never quote it as the player's frame rate.
- Fair difficulty: a player who stands still must not die in the first seconds; tune and playtest again.

## Export and publish

\`game_export\` makes the files: \`web\` zips a web game for itch.io or a download; \`godot-web\`, \`godot-windows\`, \`godot-linux\`, \`godot-mac\` export a Godot project. The macOS build is not signed: macOS will ask the player to allow it once. \`game_publish_itch\` uploads to the user's itch.io page with their own key (\`game_itch_key\`), only after they said yes to publishing this game on that page. Steam, consoles and the app stores: prepare the files and the store text; the user uploads them from their own account.
`;
