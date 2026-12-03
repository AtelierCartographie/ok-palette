# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.4.1] - 2026-12-03

### Changed

- **`categorical()` — grandes palettes** : le coût devient linéaire en nombre de couleurs (il était quadratique). Pour chaque niveau de luminosité candidat, la distance à la couleur déjà placée la plus proche était mesurée sur toutes les couleurs placées ; elle est maintenant cherchée dans un index par niveau de luminosité et par teinte (`src/nearest.ts`), qui renvoie la même distance. Le calcul de la chroma maximale dans le gamut (`maxChroma`, 11 appels par couleur) ne crée plus de tableaux et cube par multiplication, ≈ 9 × plus rapide. **Les palettes sont identiques à la 0.4.0, quelle que soit leur taille** : 63 palettes de 1 à 20 couleurs (`vif`, `pastel`, `sepia` × température × gamut, et avec `baseColor`) et 3 palettes de 3 000 couleurs sont vérifiées par `test/categorical-large.test.ts` ; 426 palettes de 300 couleurs, 6 de 4 000 et 6 millions de valeurs de `maxChroma` (sRGB, P3) ont été comparées pendant le développement.
- `categorical()` garde en cache les grandes palettes (256 couleurs ou plus, les 4 derniers jeux d'options) : redemander la même palette, ou ses premières couleurs, ne coûte plus rien. Les tableaux renvoyés restent indépendants.

Durée de `categorical(n, preset)` en millisecondes (médiane, Node 22, Apple M4 Max, `pnpm bench:categorical`) :

| n | 20 | 100 | 500 | 1 000 | 2 000 | 10 000 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `vif` 0.4.0 | 0.4 | 3.3 | 41 | 143 | 534 | 13 101 |
| `vif` | 0.1 | 0.7 | 2.8 | 4.9 | 9.2 | 46 |
| `pastel` 0.4.0 | 0.4 | 3.2 | 40 | 141 | 529 | 12 870 |
| `pastel` | 0.05 | 0.5 | 2.2 | 4.5 | 8.8 | 44 |
| `sepia` 0.4.0 | 0.4 | 3.0 | 36 | 125 | 466 | 11 347 |
| `sepia` | 0.1 | 0.5 | 2.0 | 4.0 | 8.6 | 42 |
| `vif`, `baseColor`, `"p3"` 0.4.0 | 0.4 | 3.3 | 40 | 141 | 526 | 12 678 |
| `vif`, `baseColor`, `"p3"` | 0.1 | 0.7 | 2.6 | 4.9 | 9.4 | 47 |
| `vif`, `"cmyk-coated"` 0.4.0 | 0.4 | 3.2 | 38 | 132 | 491 | 11 773 |
| `vif`, `"cmyk-coated"` | 0.1 | 0.5 | 2.2 | 4.3 | 8.6 | 43 |

Dans Chrome, un premier appel avec 9 178 couleurs (`vif`) prend 40 ms (≈ 7 s mesurées dans Khartis avec la 0.4.0), un second appel identique moins de 0,1 ms. `resolvePalette(…, { format: "webgl" })` est linéaire : ≈ 2 µs par couleur (19 ms pour 10 000), inchangé.

### Added

- `scripts/bench-categorical.ts` (`pnpm bench:categorical`) : durée de `categorical()` de 20 à 10 000 couleurs pour les préréglages ; `--src <dossier>` mesure une autre copie de `src/` (une version publiée via `git worktree add`).

## [0.4.0] - 2026-11-23

### Added

- **`baseColor`** — option de `categorical()` (et, via `colorize`, de `categoricalPatterns()`) : la palette commence par cette couleur CSS (hex, `oklch()`…, chroma bornée au `gamut`, luminosité ramenée dans la plage imprimable en CMJN) et les couleurs suivantes gardent un poids visuel comparable. La plage de teintes commence à sa teinte (`hueOffset` est ignoré ; un arc garde son amplitude et pivote pour commencer à cette teinte) ; `lightnessRange` et `chromaRange` sont recentrées pour que la couleur tombe sur le niveau de la première couleur (80 % de la luminosité, 20 % de la chroma), avec des largeurs de 0,2 en luminosité et 45 % de la chroma de la couleur (au moins 0,02), ou celles des plages passées en option. La chroma prise en compte est celle de la couleur bornée au gamut : une couleur hors gamut donne la même palette que sa version bornée, et les couleurs suivantes ne sont pas plus saturées qu'elle. Ajouter une classe ne modifie toujours pas les couleurs précédentes.
- Tests (`pnpm test`, `node:test`, sans dépendance) : `categorical()`, `baseColor`, et choix de la luminosité quand la chroma sort du gamut.

### Changed

- `categorical()` : quand elle vient de `baseColor`, la première couleur est écrite plus finement (luminosité à deux décimales en pourcentage, chroma à quatre : `oklch(61.22% 0.2082 22.24)`), pour qu’une couleur hex se retrouve à l’identique. Sans `baseColor`, la sortie est identique à la 0.3.0 (160 configurations comparées).

### Fixed

- `categorical()` — choix de la luminosité quand la chroma visée sort du gamut. Le score (ΔE OK au plus proche × √(chroma gardée / chroma visée)) laissait gagner un niveau clair et presque gris, très éloigné de couleurs toutes saturées : une classe sortait nettement plus pâle que les autres (ex. première couleur `oklch(85% 0.34 233)`, 6 classes : en `"p3"`, la classe 5 à `oklch(89% 0.059 278)` alors que la teinte tient ~0,18 à L 69 % ; en `"cmyk-coated"`, la classe 3 à `oklch(89% 0.036 323)`). Les niveaux qui gardent moins de 60 % de la chroma que la teinte atteint sur son meilleur niveau (dans les cibles de `chromaRange`) sont désormais écartés. Les palettes des préréglages `vif`, `pastel` et `sepia` sont inchangées en `"srgb"`, `"p3"` et `"none"` (405 palettes comparées) ; en CMJN, 72 sur 270 changent. Ajouter une classe ne modifie toujours pas les précédentes.

## [0.3.0] - 2026-11-20

### Added

- **Gamuts d'impression CMJN** — `gamut: "cmyk-coated"` (offset, papier couché) et `gamut: "cmyk-uncoated"` (offset, papier non couché) sur `sequential()`, `divergent()`, `divergentSequential()`, `categorical()` et, via `colorize`, `categoricalPatterns()`. Chaque gamut est l'intersection des deux générations de normes ISO 12647-2 (couché : FOGRA39 et FOGRA51 ; non couché : FOGRA29 et FOGRA52), pour que la palette s'imprime quel que soit le profil de l'imprimeur. La chroma de chaque classe est bornée à ce qui est à la fois affichable en sRGB et imprimable ; la luminosité reste au-dessus du noir imprimable, assez haut pour que la classe la plus sombre garde sa teinte (OKLab L ≥ 0,34 en couché, ≥ 0,50 en non couché), ce qui remonte l'extrémité sombre des rampes séquentielles et divergentes et borne `lightnessRange` des palettes catégorielles ; dans les rampes, la perte de chroma près du noir est étalée sur les classes sombres (`smoothDarkChroma`) pour éviter une dernière classe grisée en rupture avec les autres. Sur le jeu d'essai (1 959 classes), les classes qui ne s'impriment pas comme elles s'affichent passent de 38–54 % (couché) et 54–69 % (non couché) en `"srgb"` à 0, contrôlé avec chacun des quatre profils. Types `CmykGamut` et `Gamut` étendus.
- Tables de gamut CMJN précalculées (`src/cmyk-gamuts.data.ts`, ≈ 1,7 Ko gzip par profil) par `scripts/build-cmyk-gamuts.ts` (`pnpm build:cmyk-gamuts`) à partir des profils ICC (Adobe pour FOGRA39/29, ECI via le registre de l'ICC pour FOGRA51/52, non versionnés), avec [jsColorEngine](https://github.com/glennwilton/jsColorEngine) en dépendance de développement uniquement : la bibliothèque reste sans dépendance.
- `scripts/build-cmyk-luts.ts` (`pnpm build:cmyk-luts`) : tables sRGB → CMJN (grille 33³, colorimétrie relative sans BPC) pour l'export des valeurs CMJN du générateur web ; hors bibliothèque.
- `scripts/diagnose-cmyk.ts` (`pnpm diagnose:cmyk`) : précision des tables, classes non imprimables et confondues à l'impression en `"srgb"` et en CMJN, écart à l'export selon l'intention de rendu (relative, relative + compensation du point noir, perceptive).

### Changed

- `formatOklch` (interne) passe de `src/oklab.ts` à `src/gamut.ts`. Les palettes `"srgb"`, `"p3"` et `"none"` sont inchangées (2 674 palettes comparées à la 0.2.0).

## [0.2.0] - 2026-11-20

### Changed

- **Gamut** — `sequential()`, `divergent()` et `divergentSequential()` renvoient désormais par défaut des `oklch(L C H)` calculés en JS, dont la chroma est bornée classe par classe au maximum du gamut sRGB (`gamut: "srgb"`). Auparavant, ces fonctions renvoyaient du CSS (`color-mix()`, couleurs relatives) dont une partie des classes sortait du gamut sRGB et était écrêtée par le navigateur (52 % des classes séquentielles et 22 % des classes divergentes du jeu d'essai). Les classes qui étaient dans le gamut gardent le même rendu ; les autres perdent un peu de chroma, à luminosité et teinte égales. `gamut: "none"` rétablit la sortie CSS d'avant.
- `categorical()` — les couleurs produites changent (l'API et les options restent identiques) :
  - la chroma est bornée au maximum atteignable en sRGB pour chaque (L, H) : plus aucune couleur hors gamut, donc plus d'écrêtage par le navigateur (avant : jusqu'à 11 couleurs sur 16 hors gamut avec `vif`) ;
  - la luminosité n'est plus imposée par `i % 3` : pour chaque nouvelle couleur, le niveau (parmi 11) le plus éloigné en ΔE OK des couleurs déjà placées est retenu, pondéré par la part de chroma conservée dans le gamut ;
  - une plage de teintes de 270° ou moins est traitée comme un arc : ses deux extrémités sont utilisées en premier ;
  - ajouter une classe ne modifie toujours pas les couleurs précédentes.
- `presets` : `vif` passe à L 0,55–0,8 ; `pastel` à C 0,05–0,12 et L 0,78–0,93 ; `sepia` à H 25–85°, C 0,03–0,08 et L 0,4–0,92 (ΔE OK min à 8 classes : 0,007 → 0,05).
- `temperature` : `chaude` passe de 300–480° à 330–450° (sans violets ni magentas, jusqu'au jaune doré) ; `froide` de 120–300° à 140–300°.

### Added

- Option `gamut: "srgb" | "p3" | "none"` (défaut `"srgb"`) sur `sequential()`, `divergent()`, `divergentSequential()`, `categorical()` et, via `colorize`, `categoricalPatterns()`. `"p3"` borne au gamut Display P3 ; `"none"` garde le comportement CSS pur. Type `Gamut` exporté.
- Lecture des couleurs CSS en JS (hex, noms, `rgb()`, `hsl()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()`, `color()`), avec repli sur le navigateur pour les autres syntaxes et sur la sortie CSS pure si la couleur est illisible.
- `scripts/diagnose-ramps.ts` (`pnpm diagnose:ramps`) : classes hors gamut, écart entre couleur calculée et affichée et classes voisines confondues, pour les palettes séquentielles et divergentes, en `none` / `srgb` / `p3`, sur écran sRGB et P3. `pnpm diagnose:categorical --gamut p3` mesure les palettes catégorielles en P3.
- `scripts/diagnose-categorical.ts` (`pnpm diagnose:categorical`) : couleurs hors gamut et ΔE OK minimal de chaque préréglage × température, de 2 à 16 classes.

## [0.1.0] - 2026-03-04

### Added

- Initial release
- `sequential()` — palette séquentielle monochrome ou bi-tons via `color-mix(in oklch, …)`
- `divergent()` — palette bi-polaire avec pivot teinté automatique et espace d'interpolation configurable (`oklab` | `oklch`)
- `divergentSequential()` — palette divergente construite comme deux `sequential()` miroir
- `categorical()` — palette catégorielle via séquence de Van der Corput, avec `hueOffset`, `hueRange`, `chromaRange`, `lightnessRange`
- `categoricalPatterns()` — paramètres de motifs catégoriels pour motif.js
- `sequentialPatterns()` — paramètres de motifs séquentiels pour motif.js
- `resolveColor()` / `resolvePalette()` — résolution CSS → chaîne ou tuple WebGL via OffscreenCanvas
- Presets (`vif`, `pastel`, `sepia`) et filtres de température (`mixte`, `chaude`, `froide`)
- TypeScript : types complets exportés
