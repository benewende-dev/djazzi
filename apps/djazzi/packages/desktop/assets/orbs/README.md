# Orbes de réflexion

Depuis le 30/11/2026, les orbes sont dessinées pour Djazzi (maquette « style
doux » validée par le fondateur, claude.ai/artifact/2xeKbLgiwoHEKwbsLMRHUK),
à la place du moteur de [thinking-orbs](https://github.com/Jakubantalik/thinking-orbs)
repris le 24/11/2026 :

- « Réflexion… » (`solving`) : R1, le D en pointillé léger, les yeux font un tour puis clignent ;
- « Au travail… » (`working`) : A3, le D plein, les yeux parcourent trois lignes ;
- Recherche, Écriture, Connexion, Planification, Création, Écoute : six dessins
  sans le D (un radar, des lignes qui s'écrivent, deux points reliés, des tâches
  cochées, un cercle qui devient carré puis triangle, des colonnes de voix).

Un cycle dure 3,2 s. « Moins d'animations » montre une image fixe, au milieu du cycle.

- `drawings.ts` : les dessins, en formes (points, ellipses, chemins) autour du
  centre du D (`CX = 505`, `CY = 376`), sans canvas ni React ;
- `thinking-orb.tsx` : l'orbe sur le bureau et dans le navigateur (canvas) ;
- `thinking-orb.native.tsx` : l'orbe sur le téléphone (react-native-svg) ;
- `orb-for.ts` : quelle orbe pour quelle action de l'agent, le seul point d'entrée.

Restent de thinking-orbs (Jakub Antalik, licence MIT, `LICENSE`) : `theme.ts`,
tel quel, l'horloge du canvas de `thinking-orb.tsx` (une seule horloge, pause
hors écran) et les noms des états de `types.ts`.

`brand.mjs` copie ce dossier dans le bureau (`components/djazzi-orbs/`) et dans
le téléphone (`src/components/djazzi-orbs/`).
