# Performance: P2 (Tâche 6)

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
| `island.glb` (la carte, chargée une fois) | 89 801 | 1 539 Ko |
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
