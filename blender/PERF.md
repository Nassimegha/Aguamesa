# Performance: P2 (Tâche 6)

## Carte de l'île : avant / après la branche `p2/carte-premium` (6 déc)

Mesuré sur le même PC (GPU Intel intégré), Chrome piloté par Playwright, **pixel ratio 1**, écran de téléphone 390×844. « CPU ×4 » = ralentissement de Chrome DevTools (`Emulation.setCPUThrottlingRate`). Les draw calls et les triangles comptent toutes les passes de rendu (ombre, reflet de l'eau, image). Méthode et captures : [`AUDIT-CARTE.md`](AUDIT-CARTE.md).

| Écran | Avant | Après |
|---|---|---|
| Carte, vue d'ensemble : FPS | 46-47 | **60** |
| Carte, vue d'ensemble : FPS avec CPU ×4 | **11** | **18 à 35** (voir la note) |
| Carte, vue d'ensemble : draw calls par image | **236** | **142** |
| Carte, vue d'ensemble : triangles par image | 270 000 | 183 000 à 196 000 |
| Carte, vue rapprochée (Café / Château) : FPS | 47 | **60** |
| Carte, vue rapprochée : FPS avec CPU ×4 | 29 | 21 à 34 |
| Carte, vue rapprochée : draw calls | 47-51 | 76-78 (avec le joueur, les lampadaires et le fantôme) |
| Visite du Café (comptoir) : FPS / CPU ×4 | 60 / 51,5 | 60 / 48 |
| Chargement de la carte (clic → pastilles, cache chaud, en local) | 1,75 s | 2,2 s |

**Ce qui a fait gagner** (dans l'ordre de l'effet mesuré) :
1. **Plus de raycasts pour les pastilles :** ~25 % du CPU de la carte partait dans des rayons lancés contre les 90 000 triangles du terrain. Une grille de hauteurs est calculée une fois au chargement (20 ms, erreur moyenne 12 cm), puis chaque test ne coûte que deux lectures de tableau.
2. **Ombre figée :** l'île ne bouge pas, donc la carte d'ombre est dessinée une fois, puis seulement pendant le fondu jour/nuit.
3. **Moins de draw calls :**
   - nuages fusionnés (1 mesh par nuage au lieu de 4 à 7) ;
   - oiseaux, fumée, brume, halos et joueur exclus du reflet de l'eau (couche 1) ;
   - de loin, chauves-souris, fantôme et contour du joueur cachés.
4. **Pixel ratio 1,5 sur la carte en mobile** (l'île y est dessinée jusqu'à 3 fois par image).
5. **Pastilles :** le DOM n'est écrit que quand une valeur change, et le rect du canvas n'est relu que toutes les 30 images (avant, il forçait un layout à chaque image).
6. **Nœuds statiques de l'île figés** (`matrixAutoUpdate = false`), sauf ceux qui bougent : bateaux, grande roue, manège, dauphin, baleine.

**Ce qui coûte en plus, et pourquoi on le garde :**
- **le joueur :** 1 personnage, ~12 meshes + contours, 143 à 149 Ko ;
- **les routes :** 4 draw calls au total grâce à l'instanciation, et **une seule** vraie lumière qui suit le joueur ;
- **le fantôme du Château.**

Le chargement prend ~0,5 s de plus : le joueur se télécharge en parallèle de l'île, et la grille de hauteurs et les points d'arrivée sont calculés.

**Note honnête sur le CPU ×4 :** sur ce PC, la même version donne de 18 à 35 FPS d'une mesure à l'autre. Une fois, Windows a même bridé le navigateur à 24 FPS, y compris sur une page vide. Le chiffre « avant » (11) était stable sur 3 mesures ; le gain est donc réel, mais les chiffres « après » sont une fourchette, pas une valeur précise. **Un vrai téléphone reste à mesurer** (voir la fin de ce fichier).

**Poids ajoutés au bundle :**
- `player_man.glb` (149 Ko) et `player_woman.glb` (143 Ko) ;
- la police Baloo 2 en 2 graisses (2 × 21 Ko, sous-ensemble latin, WOFF).

**Poids retirés :** 4 images du template Devvit jamais utilisées (`public/earth_*.jpg`, `snoo.png`), soit **1,18 Mo de moins**.

**Le personnage :** il est sous les 300 Ko demandés. En triangles visibles, il en fait ~2 170 en tenue de base, et jusqu'à ~3 100 (homme) ou ~3 270 (femme) en tenue de pirate. C'est 9 % au-dessus de l'objectif de 3 000 : de très haut, la tenue la plus chargée reste à affiner.

Mis à jour le 2026-12-05, après la refonte des 6 lieux pour le cadrage téléphone et l'ajout des niveaux de déco (`decor_kit.py`). Ce fichier sépare ce qui a été **mesuré** de ce qui ne l'a **pas** été.

## Poids des fichiers (mesuré)

Compression : `weld` + `meshopt` (jamais `optimize`). Les textures cuites par Cycles sont en WebP dans le `.glb`.

| Fichier | Triangles (tout compris, niveaux de déco 2 à 5 inclus) | Poids |
|---|---|---|
| `loc_cafe.glb` | 22 692 | 753 Ko |
| `loc_beach.glb` | 19 446 | 648 Ko |
| `loc_pirate.glb` | 16 444 | 496 Ko |
| `loc_fair.glb` | 14 786 | 584 Ko |
| `loc_castle.glb` | 13 216 | 477 Ko |
| `loc_chalet.glb` | 10 622 | 550 Ko |
| `island.glb` (la carte, chargée une fois ; Chalet tourné vers la mer et Fête foraine réorganisée le 6 déc) | 90 201 | 1 543 Ko |
| un client `char_*.glb` | ≈ 4 000 | 25 à 72 Ko |
| un verre `glass_*.glb` | ≈ 200 à 600 | 6 à 13 Ko |

**Budgets du brief (Tâche 6) :**
- moins de 50 000 triangles par lieu : ✅ le pire cas (Café, décor complet, plus un client et un verre) est autour de 27 000 ;
- moins de 3 Mo par lieu : ✅ le plus lourd fait 0,75 Mo.

**Draw calls par lieu** (journal de Blender, niveau 5 affiché) :

| Lieu | Draw calls |
|---|---|
| Café | 45 |
| Château | 41 |
| Fête foraine | 33 |
| Chalet | 28 |
| Bateau pirate | 26 |
| Plage | 35 |

Chaque niveau de déco ajoute seulement 1 à 5 meshes : les objets mats d'un niveau sont fusionnés en un seul mesh à couleurs de sommets.

Le poids a augmenté depuis la première version (80 à 460 Ko) pour deux raisons : le dessus de comptoir a sa propre texture de 1024 px dans chaque lieu (il était flou), et les décors du cadre téléphone ont été ajoutés.

## Temps de chargement (estimé, pas mesuré)

0,5 à 0,75 Mo par lieu, plus 3 à 7 clients de 50 Ko : environ 1 Mo par nuit. Sur une 4G moyenne (5 à 10 Mbit/s), comptez 1 à 2 secondes de téléchargement la première fois, puis presque rien grâce au cache (`THREE.Cache`). C'est dans le budget de 2 secondes, mais c'est un calcul, pas une mesure.

## FPS sur téléphone : **toujours non mesuré**

Le PC de développement rend le WebGL sans GPU (1,5 FPS dans le navigateur piloté). Ce chiffre ne dit rien du rendu sur un vrai téléphone.

**À faire, sur un vrai téléphone, dans l'app Reddit :**
1. Ouvrir le post de playtest.
2. Jouer une nuit, puis visiter les 6 lieux avec « Bar level 5 » sélectionné (le pire cas : déco complète).
3. Noter le modèle du téléphone et la fluidité ressentie. Avec `npm run dev:local` sur le Wi-Fi, le paramètre `?fps=1` de `main.ts` affiche un vrai chiffre.

Le moteur a déjà un filet de sécurité : `scene.ts` baisse la résolution de rendu par paliers (2 → 1,5 → 1,25 → 1) si le téléphone tombe sous 48 FPS.

## Clip et captures pour le pitch

`scene.ts` a un mode capture (`setManual(true)` puis `step(dt)`) : le jeu avance image par image, quelle que soit la vitesse du PC. Il a servi à produire :
- `bar-grows-cafe.mp4` : le Café du niveau 1 au niveau 5, 30 images/s ;
- les captures des 6 bars au niveau 5.

Ces fichiers sont hors du repo (règle de l'équipe : pas de vidéos dans git), dans `Documents\Aguamesa-media\`.

## Pièges déjà documentés (voir `blender/README.md`)

- `gltf-transform optimize` supprime les empties sans mesh : utiliser `weld` + `meshopt` séparément.
- `primitive_cube_add(size=1)` + `obj.scale=(sx,sy,sz)` directement, pas divisé par 2.
- Blender n'exporte que la dernière action d'animation, sauf si on empile les actions sur des pistes NLA.
- `GLTFLoader` renvoie les animations dans `gltf.animations`, pas dans `gltf.scene.animations`.
- Émission > 2,4 : néons et flammes deviennent blancs sous le tone mapping ACES (plafonnée dans `mat()`, et adoucie dans `location.ts`).
- L'échelle d'un objet s'applique dans ses axes **locaux**, avant la rotation : un tore tourné de 90° doit être mis à l'échelle en `(rx, rz, …)`, sinon il s'étire (bug du « V » du miroir).
