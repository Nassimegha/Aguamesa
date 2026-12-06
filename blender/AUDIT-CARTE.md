# Audit de la carte, des transitions et de l'interface (étape 0)

Fait le 6 décembre 2026 sur la branche `p2/carte-premium`, avec `npm run dev:local` et un Chrome piloté par Playwright. Le PC a un GPU Intel intégré, et le pixel ratio du navigateur est 1. Les captures sont dans [`screenshots/audit-carte/`](screenshots/audit-carte/).

Ce fichier sépare ce qui a été **mesuré** de ce qui est **supposé**. Aucun code n'a été modifié pour cet audit.

---

## 4. Mesures (en premier, parce qu'elles changent le plan)

Méthode : `renderer.info` sans remise à zéro automatique, divisé par le nombre d'images, sur 4 à 5 secondes. Tous les passages de rendu sont comptés : ombre, reflet de l'eau, puis image finale. Le ralentissement CPU ×4 est fait avec `Emulation.setCPUThrottlingRate` de Chrome DevTools.

| Écran | FPS | FPS avec CPU ×4 | Draw calls / image | Triangles / image |
|---|---|---|---|---|
| Carte, vue d'ensemble (téléphone 390×844) | **46 à 47** | **11** | **236** | 270 000 |
| Carte, vue d'ensemble (bureau 1280×720) | 47 | non mesuré | 279 | 272 000 |
| Carte, Café choisi (vue rapprochée) | 47 | 29 | 47 à 51 | 247 000 |
| Visite du Café (comptoir, client, niveau de déco 5) | 60 | 51,5 | 65 | 37 600 |

- **Chargement de la carte :** 1,75 s entre le clic et l'apparition des pastilles. C'est en local avec le cache chaud ; `island.glb` pèse 1,54 Mo. Sur un téléphone en 4G, ce n'est **pas mesuré**.
- **Mémoire GPU sur la carte :** 352 géométries, 31 textures, 32 programmes de shader.
- **Profil CPU de la carte (vue d'ensemble, 4 s) :**
  - **environ 25 % du temps** part dans les raycasts (`getVertexPosition`, `checkGeometryIntersection`, `intersectTriangle`). Ils servent à savoir si une pastille est cachée par l'île : toutes les 12 images, un rayon par lieu est testé contre les ~90 000 triangles du terrain (`map.ts`, autour de la ligne 937) ;
  - 6,7 % pour `getProgram` et `getParameters` : three.js réévalue les programmes de shader à chaque passage, sans doute à cause du plan de coupe du reflet ;
  - le reste, c'est le rendu.
- **Conclusion :** la carte est **limitée par le CPU** (11 FPS avec CPU ×4), pas par le GPU. Elle dépasse aussi l'objectif de moins de 150 draw calls. Le comptoir, lui, tient déjà l'objectif. Les causes, par ordre de poids :
  1. les raycasts des pastilles ;
  2. l'île rendue 3 fois par image (ombre, reflet, image) ;
  3. l'ombre recalculée à chaque image alors que presque tout est immobile ;
  4. `flatShading = true` forcé sur chaque matériau de l'île.
- **Pas mesuré :** un vrai téléphone. Un téléphone a un pixel ratio de 2 à 3, donc 4 à 9 fois plus de pixels que ce test.

---

## 1. Problèmes visuels de la carte

| # | Problème | Où le voir | Gravité |
|---|---|---|---|
| V1 | **En Jour (le mode par défaut), le brouillard délave tout.** La mer devient grise ou beige et le ciel se confond avec l'eau. En portrait, la caméra recule jusqu'à ×1,9 (`portrait()`), donc le brouillard s'épaissit encore. | 01 | Haute |
| V2 | **L'île est petite à l'écran :** environ 25 % de l'écran sur téléphone, 15 % sur bureau. Le reste est de la mer vide. | 01, 02, 03 | Haute |
| V3 | **La goutte est invisible en vue d'ensemble.** Sur un long trajet, elle **arrive environ 15 s après la caméra** : du Café au Château, il y a 55 points de chemin à 3,75 points/s, contre 1,8 s pour la caméra. On arrive au lieu et le joueur n'y est pas. | 05 | Haute (étape 1) |
| V4 | **Les pastilles s'empilent en colonne** au-dessus de l'île, avec des tiges jusqu'à ~110 px qui traversent d'autres lieux. « Pirate Ship » touche le bord gauche (x = 8 px). Sur bureau, les 6 pastilles se serrent au centre. | 01, 03 | Haute |
| V5 | **Vues rapprochées :** la moitié basse de l'écran est faite de gros sapins sombres et de terrain plat aux triangles bien visibles (`flatShading` forcé). La nuit, ce n'est qu'une masse vert foncé. | 04, 05 | Moyenne |
| V6 | **Château :** les morceaux de rempart ressemblent à des dalles posées à part (on ne voit pas de liaison au sol), et le tiers bas du cadre est vide. | 05 | Moyenne |
| V7 | **Nuages :** des icosaèdres sans subdivision, qui ont l'air de boîtes grises plates. La nuit, ce sont des taches gris-bleu. | 03 | Basse |
| V8 | **Rochers et îlots au loin :** en Jour, ils semblent flotter, parce que la mer autour d'eux prend la couleur du brouillard. *Supposé* d'après la capture, pas vérifié objet par objet. | 01 | Moyenne |
| V9 | **Reflet de la lune :** une grosse tache claire sur la mer, hors de l'île, qui attire l'œil (bureau). | 03 | Basse |
| V10 | **Lanternes du chemin :** elles existent dans `build_map.py` (une tous les ~13 m) mais elles sont fusionnées dans `PathProps`, sans émission. On ne les voit pas la nuit. | 02, 04 | Moyenne (étape 2) |
| V11 | **Un seul chemin en anneau ouvert :** Café → Plage → Chalet → Fête → Bateau → Château. **Il n'y a pas de route Château ↔ Café**, alors qu'ils sont à ~37 m l'un de l'autre. Le trajet fait le tour de l'île (~130 m). | `map_meta.json` | Haute (étape 2) |
| V12 | **Ombres temps réel** (PCF, 1024 sur mobile, 2048 sur bureau), recalculées à chaque image. Seuls les bateaux, la grande roue, le manège et la goutte bougent. | perf | Moyenne |

Ce qui marche déjà bien et qu'il faut garder : la vue rapprochée du Café la nuit (fenêtres chaudes, guirlande, terrasse), l'eau avec l'écume au bord, les fenêtres roses du Château, et le vol de caméra (1,8 s, easing doux, petit saut en hauteur).

## 2. Problèmes d'interface

| # | Problème | Où |
|---|---|---|
| U1 | **Aucune police embarquée.** La pile est `"Trebuchet MS", "Segoe UI", sans-serif`. Android n'a pas Trebuchet, donc on tombe sur Roboto : générique, rien de « dessiné ». `game.css` a en plus une autre pile (`-apple-system…`). | `styles.css:16`, `game.css:6` |
| U2 | **Des emoji servent d'icônes principales,** ce qui va contre le brief (§ Tâche 5) : 🎮 Free Play, ⭐ Levels, 🏆 Leaderboard, 🍺 Shelf, ☀️ et 🌙 Jour/Nuit, 🔒, et 😄 😐 💦 🎲 dans la Visite. | 07, 06 |
| U3 | **Boutons sous 48 px de haut :** « How it works » (40), « Hide panel » (27), Bar level 1 à 5 (36×36), les réactions (42), « Levels here » (44). | mesuré dans le DOM |
| U4 | **Visite :** le bouton ← chevauche le cartouche du titre. « Drag to look around » est écrit sur le client. Le 4e bouton de réaction (🎲) n'a pas de texte et a l'air désactivé. Le panneau coupe la tête du client. | 06 |
| U5 | **Pastilles de la carte :** le sous-titre « Free play » est en ~11 px, peu lisible sur téléphone. | 01 |
| U6 | **Accueil :** fond noir uni, sans le monde derrière. Tout est propre mais plat. | 07 |
| U7 | À 360 px de large, **aucun texte coupé** n'a été trouvé (test automatique `scrollWidth > clientWidth`). ✅ | |

## 3. Transitions

| De → vers | Ce qui se passe | Problème |
|---|---|---|
| Accueil → carte | ~1,75 s de chargement. **Pas capturé** image par image. | À vérifier pendant l'étape 4 |
| Carte : choisir un lieu | Vol de caméra de 1,8 s, fluide. La goutte, elle, part beaucoup plus tard (V3). | Synchroniser joueur et caméra |
| Carte → lieu (« Enter ») | **Fondu au noir complet** (~0,5 s, `scene-fade` dans `game.ts`), puis le lieu apparaît d'un coup. | Une image noire pleine |
| Lieu → carte (←) | **Coupure sèche, sans fondu.** La caméra revient à la vue d'ensemble et oublie le lieu qu'on quitte. | Brutal ; on perd le contexte |
| Verser → score | La bulle de score apparaît en douceur et le client réagit. ✅ | |
| Fin de nuit → résultat → retour | **Pas capturé dans cet audit** : mon test automatique a cliqué à travers l'écran de résultat. Vérifié lors de la session précédente. | À refaire à l'étape 4 |

---

## 5. Plan, classé par impact visuel et par risque

**Contrainte de temps :** la soumission est lundi 8 déc avant 14h, soit environ 24 h de travail. Le prompt couvre largement plus que ça. Je propose donc un ordre où **chaque étape laisse le jeu jouable et soumettable**. Si on manque de temps, on coupe par le bas de la liste.

| Ordre | Quoi | Impact | Risque | Durée estimée |
|---|---|---|---|---|
| **0** | **Perf rapide de la carte :** remplacer les raycasts par une marche le long du rayon dans `heightmap.png` (déjà chargé), ombre calculée une fois (`shadowMap.autoUpdate = false`, avec une mise à jour quand un objet bouge vraiment), pixel ratio limité à 1,5 sur la carte en mobile. Gain attendu : environ 25 % de CPU en moins, et beaucoup moins de pics. | Haut (FPS) | Faible | 1 à 2 h |
| **1** | **Personnage joueur homme et femme** (`build_player.py`), même style que les clients : pièces rigides animées (tête, torse, bras, jambes), sans squelette. Tenues modulaires dans le même `.glb`, affichées ou cachées par leur nom. Écran de choix, `idle`, `walk`, `wave`, `enter`, un puff de 0,4 s au changement de tenue, une ombre en disque et un contour. | Très haut | Moyen | 6 à 8 h |
| **2** | **Route qui s'allume :** des lampadaires en `InstancedMesh`, posés au chargement le long du chemin grâce à `heightmap.png`, avec émission, halo additif et bande lumineuse au sol. Allumage en vague devant le joueur, extinction derrière. **Une seule** `PointLight`, qui suit le joueur. | Haut | Faible à moyen | 3 h |
| **4** | **Transitions et interface :** fondu enchaîné au lieu du noir (on garde la dernière image de la carte), fondu au retour, retour caméra sur le lieu qu'on quitte, préchargement du lieu pendant la marche. Boutons ≥ 48 px, police embarquée, icônes dessinées en SVG à la place des emoji principaux, Visite (U4). | Haut | Faible | 3 à 4 h |
| **3** | **Carte lieu par lieu :** cadrage plus serré (V2), brouillard Jour corrigé (V1), pastilles redessinées sans empilement (V4), nuages (V7), lumière chaude forte et un détail animé par lieu (fumée, drapeau, lanternes qui oscillent, fantôme). Je le fais **d'abord au chargement dans Three.js** ; je ne rebâtis `island.glb` dans Blender qu'à la fin, s'il reste du temps (voir la décision C). | Haut | Moyen à haut | le reste |
| **5** | **`PERF.md` avant/après** et une PR vers `main` (sans merge). | — | — | 30 min |

### Ce qui ne dépend pas de moi (notes pour l'équipe, aucun fichier modifié)

- Marwa (P1, `src/client/game/`) : rien n'est nécessaire pour les étapes 0 à 4. La partie verser n'est pas touchée.
- Mohamed (P3) : rien. Le choix du personnage reste local (localStorage), sans nouvel endpoint.

---

## Décisions pour toi, avant l'étape 1

**A. Branche de départ.** J'ai créé `p2/carte-premium` à partir de `feat/review-fixes-and-polish`, pas de `main`. `main` n'a pas encore les 10 commits de la passe de polish (scores, splash, clients redessinés…) ; partir de `main` ferait tout perdre ou créerait des conflits. La PR finale ira vers `main` et contiendra donc aussi ces commits, sauf si `feat/review-fixes-and-polish` est mergée avant.

**B. Les longs trajets.** Une vraie marche qui ne glisse pas va à ~1,5 à 2 m/s à l'échelle du personnage. Le tour de l'île fait ~130 m, soit plus d'une minute. Je propose :
- le personnage **marche** pour un lieu voisin (~3 s), la caméra le suit ;
- pour un lieu lointain, il **court** (un cycle de course, toujours sans glisser), et la durée est plafonnée à ~4 s : au-delà, un petit nuage de fumée le fait réapparaître ~15 m avant le lieu, puis il finit à pied.

**C. Les routes.** Il n'y a qu'un chemin en anneau ouvert. Trois options :
- **(a) Recommandé :** garder ce chemin et ajouter au chargement **une route Château ↔ Café** (bande au sol + lampes, posées sur le terrain via `heightmap.png`). Le joueur prend alors le plus court des deux sens. Sans rebâtir l'île.
- **(b)** Un vrai graphe de chemins dans `build_map.py`, puis rebâtir `island.glb` en entier. Le script est écrit pour tourner dans l'interface de Blender : il pilote la vue 3D et écrit sur le Bureau. Il faudrait l'adapter au mode sans interface, puis tout recuire et revérifier. C'est le plus propre, mais le plus risqué avant lundi.
- **(c)** Garder l'anneau tel quel.

**D. La police.** Pour une police nette et « dessinée », il faut un fichier de police dans le bundle (Devvit interdit les CDN). Je propose **une seule** police libre (licence OFL), prise sur le dépôt officiel `github.com/google/fonts`, en `woff2`, environ 30 à 60 Ko. Par exemple **Baloo 2** (ronde et chaleureuse) pour les titres, en gardant la police système pour le texte courant. Ce n'est pas un outil, mais c'est un fichier externe : j'attends ton accord.

**E. Outils.** Je n'ai **besoin d'aucune skill ni d'aucun outil à installer.** Blender 5.2, gltf-transform, Playwright et ffmpeg sont déjà là.

---

## Résultat (fin de la branche `p2/carte-premium`, 6 déc)

Les chiffres avant/après sont dans [`PERF.md`](PERF.md). Les captures « après » sont dans [`screenshots/carte-premium/`](screenshots/carte-premium/).

**Décisions prises : A à D, toutes comme recommandé.**
- A. La branche part de `feat/review-fixes-and-polish`.
- B. Lieu proche : le joueur marche. Lieu lointain : il court. Au-delà de ~3 s, un nuage de fumée le fait réapparaître ~16 m avant le lieu.
- C. Une route Château ↔ Café est posée au chargement, et le joueur prend le plus court des deux sens.
- D. La police Baloo 2 est embarquée.

### Visuel (carte)

| # | État | Ce qui a été fait |
|---|---|---|
| V1 | ✅ | Brouillard de jour divisé par 2 : la mer reste bleue. |
| V2 | ✅ | Sur téléphone, la vue d'ensemble passe de côté et plus haut : l'île occupe la hauteur de l'écran. Sur bureau, la vue classique est gardée. |
| V3 | ✅ | La goutte est remplacée par le joueur. Il part avec la caméra, va jusqu'à un point visible devant le lieu (vérifié contre le terrain et les murs du lieu), puis salue. |
| V4 | ✅ | De loin, les pastilles sont compactes (sans « Free play ») et ne s'empilent plus ; sur téléphone, la vue de côté les étale aussi. |
| V5 | ⚠️ en partie | La caméra rapprochée monte tant qu'une colline cache le lieu (c'était le cas de la Fête foraine). Les gros sapins du premier plan sont toujours là. |
| V6 | ❌ | Les remparts du Château demandent de rebâtir `island.glb` dans Blender. Pas fait avant lundi (trop risqué). |
| V7 | ✅ | Nuages plus ronds, posés autour de l'île, jamais devant la caméra. |
| V8 | ✅ | Les rochers ne semblent plus flotter : ils sont dans une mer bleue. |
| V9 | ✅ | Le reflet de lune est plus petit et plus doux. |
| V10 | ✅ | Lampadaires le long de toutes les routes, qui s'allument en vague devant le joueur. |
| V11 | ✅ | La boucle est fermée par le raccourci Château ↔ Café. |
| V12 | ✅ | Ombre figée. |

En plus :
- la lumière de nuit est plus lisible ;
- les fenêtres des lieux vacillent comme des bougies ;
- un fantôme tourne autour du Château.

### Interface

| # | État | Ce qui a été fait |
|---|---|---|
| U1 | ✅ | Baloo 2 embarquée (OFL), avec la police système en secours. Le `*` de `game.css` utilise la même pile. |
| U2 | ✅ | Icônes SVG dessinées (île, étoile, podium, étagère, cocktail, tasse, soleil, lune, cadenas, réactions, dé) à la place des emoji principaux. Le 🔥 de la série est gardé (c'est la marque de la série, partagée sur Reddit). |
| U3 | ✅ | Tous les boutons mesurés font au moins 48 px de haut. Les ronds « Bar level » font 40 px, avec une zone de tap de 48. |
| U4 | ✅ | « Drag to look around » est sous le titre, plus sur le client. Les réactions et le dé ont des icônes. Les onglets Niveaux tiennent sur 2 lignes à 360 px. |
| U5 | ✅ | Le sous-titre des pastilles passe à 0,75 rem. |

### Transitions

| De → vers | Maintenant |
|---|---|
| Accueil → carte | L'écran reste affiché pendant le chargement, puis s'efface sur l'île. Plus de noir. |
| Carte → lieu | Le joueur saute vers la porte. La dernière image de la carte reste figée pendant le chargement, puis se fond dans le lieu (zoom léger). Plus d'image noire. |
| Lieu → carte | Même fondu. La caméra revient **sur le lieu qu'on quitte**, et le joueur change de tenue dans un nuage de fumée, puis salue. |
| Pendant la marche | Le `.glb` du lieu visé se télécharge (`THREE.Cache`). |

### Reste à faire, si on a le temps (pas avant la soumission sans accord)

- **Un vrai téléphone dans l'app Reddit :** FPS, chargement, et le choix du personnage, qui s'ouvre au premier accès à l'île.
- **`island.glb` dans Blender :** remparts du Château (V6), terrain moins facetté, lampadaires cuits.
- **La tenue de pirate :** l'alléger pour passer sous 3 000 triangles.
