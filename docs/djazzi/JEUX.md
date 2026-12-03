# Créer un jeu

Demande du 30/11/2026 : des jeux complets et haut de gamme (guerre, aventure,
plateforme…), que la personne crée, peaufine et améliore au fur et à mesure,
puis exporte et publie. L'entrée est le serveur MCP `djazzi-game` de l'instance
(`packages/instance/src/game-mcp.ts`), découvert par le skill « Create a game »
(`src/game-skill.ts`). Ce document dit ce que l'outil fait, ce qu'il ne fait
pas, et comment le tenir à jour.

## Ce qu'on promet

Un jeu complet au rendu haut de gamme : lumière physique et ombres douces,
post-traitement, physique, ennemis qui voient et réagissent, menus, réglages,
son, commandes clavier, souris, tactiles et manette, un niveau soigné d'abord,
puis d'autres à chaque demande. Ce n'est pas une production de studio (des
centaines d'heures, des cinématiques en capture de mouvement, du multijoueur en
ligne) : le skill le dit tel quel. Aucun jeu existant n'est recréé, même
renommé ; un jeu de guerre est une fiction (factions et lieux inventés).

## Les gabarits

Un jeu part d'un gabarit qui se joue déjà bien (`packages/instance/game-templates/`) :

| Gabarit | Pour | Moteur |
|---|---|---|
| `three-action` | Guerre, tir, action 3D, survie, course (avec un véhicule à la place du joueur) ; navigateur et téléphone | three.js 0.187.0, postprocessing 6.39.6, Rapier 0.21.0 |
| `three-anime` | Exploration, jeu doux ou d'histoire, style dessin animé ou manga ; navigateur et téléphone | three.js 0.187.0 et ses add-ons |
| `phaser-adventure` | Plateforme, aventure 2D, RPG vu de dessus, arcade | Phaser 4.2.1 |
| `godot-adventure` | Aventure 3D à télécharger (Windows, Linux, macOS), aussi en web | Godot 4.7.2 |

Le gabarit `three-action` a depuis le 30/11/2026 de vrais soldats animés : le
mannequin de la Universal Animation Library de Quaternius (CC0), avec ses
captures de marche, course, sprint, visée en haut, en face et en bas,
rechargement, touché, mort et saut. Les jambes courent pendant que le buste
vise. Le casque, le gilet, le sac et l'arme sont posés sur ses os ; un jeu change
leurs couleurs ou en ajoute. Les murs et le sol sont des photographies Poly Haven
(béton et sable), déclarées dans `game.json` (`surfaces`). Une texture téléchargée
par `game_assets` les remplace en nommant son dossier. Le soldat en formes simples
reste quand le fichier manque (un jeu fait avant), avec la même interface.

Le gabarit `three-anime` vient de la maquette « Rue sous la pluie », validée
le 03/12/2026 après avoir regardé les rendus three.js les plus aimés sur X :
la plupart sont stylisés façon dessin animé plutôt que réalistes. Ombres en
trois aplats, contours à l'encre, chaussée mouillée qui reflète (un miroir
sous un asphalte percé de flaques), pluie et ricochets, herbe dans le vent,
ciel et nuages peints qui passent à la nuit, halo et flou de profondeur. La
partie : une écolière retrouve des chatons perdus dans la rue avant la nuit
(`game.json` → `rules`). Tout est dessiné par le code, sans fichier téléchargé ;
les add-ons de three.js qu'il importe sont copiés avec lui (`ANIME_ADDONS`).
Il dessine en WebGL, comme `three-action`. Lancé par l'essai automatique
(`?autoplay=1`), il prend la qualité basse : en qualité haute, l'essai sur
ordinateur était coupé à 45 s ; `?quality=high` force le rendu complet.

Les gabarits web lisent deux conventions que l'essai automatique utilise :
`?autoplay=1` lance la partie sans clic, `window.__game` donne l'état
(`playing`, `win`, `lose`, `error`) et les images par seconde. Depuis le
02/12/2026, `window.__game.drill()` (action 3D) touche chaque ennemi puis en
abat un, par le même code qu'une balle (`hurtEnemy`) : l'essai l'appelle à
mi-partie, parce qu'un scénario de touches ne touche jamais personne et qu'un
jeu qui plantait au premier coup passait l'essai. Les moteurs sont
copiés dans le dossier du jeu (`vendor/`) : aucun script ne vient d'un autre
site, le jeu marche hors ligne et sur itch.io. Une image ou un son déclaré dans
`game.json` (`images`, `sounds`) remplace ce que le gabarit dessine ou
synthétise.

Un jeu web est une app Djazzi (`apps/<slug>/`, ses fichiers dans `dist/`) : il
s'ouvre à son adresse et se recharge quand `dist/` change. Un jeu Godot est dans
`games/<slug>/` et se joue dans le navigateur après un export `godot-web`.

## Les versions

Chaque changement demandé devient une version (`game_version`) : `game.json`,
le manifeste de l'app ou `project.godot` prennent le numéro, `CHANGELOG.md`
gagne une ligne en tête, et le dépôt git propre au jeu garde les fichiers avec
une étiquette `v<numéro>`. Revenir en arrière (`game_restore`) ne supprime rien :
les modifications non enregistrées deviennent d'abord une version, puis les
fichiers de l'ancienne version reviennent comme une nouvelle version, et le
journal des changements reste celui du jour.

## Les outils

| Outil | Ce qu'il fait |
|---|---|
| `game_new` | Crée le jeu depuis un gabarit, avec ses moteurs et la version 0.1.0 |
| `game_version`, `game_versions`, `game_restore` | L'historique ci-dessus |
| `game_assets` | Ciels HDR, textures PBR et modèles glTF de Poly Haven (CC0), cités dans `CREDITS.md` ; seuls `api.polyhaven.com` et `dl.polyhaven.org` sont joints, 80 Mo au plus par ressource |
| `game_playtest` | Joue le jeu dans Chromium sans écran, en ordinateur ou en téléphone, et rend erreurs, fichiers manquants, captures (vides ou non) et ce que dit `window.__game`. Les images par seconde sont celles d'un rendu logiciel : elles comparent deux versions, pas la machine du joueur. Chromium tourne à la priorité la plus basse (`nice -n 19`) : l'instance n'a qu'un cœur partagé, et le serveur doit garder la main pendant l'essai (02/12/2026). Un essai joue 30 s au plus et s'arrête de lui-même à 45 s : le client MCP de l'agent abandonne à 60 s, et sans limite l'agent ne recevait rien (deux essais sur cinq le 02/12/2026). Un essai coupé rend ce qu'il a vu et le dit (`cut`) |
| `game_sound` | Un son, une ambiance ou une boucle par earshot, sur l'instance |
| `game_export` | Zip web, ou export Godot (web, Windows, Linux, macOS) |
| `game_itch_key`, `game_publish_itch` | La clé itch.io de la personne, puis l'envoi par butler, seulement après son accord |

Ce qui reste à la personne : l'app macOS n'est pas signée (macOS demande de
l'autoriser une fois) ; Steam, les consoles et les magasins d'apps se
préparent mais s'envoient depuis son compte ; un projet Unity ou Unreal se
construit sur son ordinateur.

## L'image

L'étape `game` du `Dockerfile` de l'instance installe, chacun épinglé par
version et empreinte SHA-256 : Godot et les seuls modèles d'export utilisés
(web sans threads, Linux x86_64, Windows x86_64, macOS, pas les 1,28 Go
complets), butler, earshot dans son propre environnement Python, et les moteurs
web depuis `apps/djazzi/engines/game/package-lock.json`
(`copy-vendor.mjs` les range comme dans un jeu). Les soldats et les surfaces
viennent de `engines/game/assets.lock` (adresse et empreinte par fichier) ;
`make-characters.py` ne garde du pack que les 19 animations que le gabarit
joue (2,8 Mo au lieu de 6,5 Mo), et la bibliothèque complète reste dans l'image
(`/opt/djazzi-game/library/`). Elle lance aussi chaque
gabarit Godot quelques images : un script qui ne s'exécute pas fait échouer
l'image, pas le premier jeu de quelqu'un.

**Changer une version de moteur** : changer `package.json` et le verrou dans
`engines/game/`, ou l'`ARG` et l'empreinte dans le `Dockerfile` ; refaire tourner
les gabarits dans `game_playtest` (ordinateur et téléphone) ; mettre à jour le
tableau des gabarits ci-dessus et `GODOT_VERSION` dans `game-mcp.ts`.

La bibliothèque de skills a une catégorie « games » : les skills de
`gamedev-skills/awesome-gamedev-agent-skills` (genres, disciplines, Godot,
Unity, Unreal, moteurs web) et ceux d'earshot, sous « creative ».
