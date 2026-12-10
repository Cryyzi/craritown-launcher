# Direction artistique CrariTown

**Concept : « Usine vue depuis les lunettes FPV ».** Une zone industrielle Minecraft au crépuscule, survolée par des drones. L'interface reprend l'affichage des lunettes de pilote FPV (OSD) : coins de cadrage, télémétrie en cyan, jauge segmentée comme une batterie.

## Couleurs

| Rôle | Couleur | Utilisation |
|---|---|---|
| Carbone | `#0B0E13` | Fond principal |
| Acier sombre | `#121722` / `#1A2130` | Panneaux, cartes |
| Ligne | `#243045` | Bordures fines |
| **Orange hélice** | `#FF6B1A` | Couleur de marque : boutons, logo, accents, « TOWN » |
| Orange clair | `#FFB27A` | Reflets, traînées des drones |
| **Cyan OSD** | `#22D3EE` | Informations façon HUD, cadres, caméra du drone |
| Texte | `#E8ECF2` / `#8691A6` | Texte principal / secondaire |

Règle simple : **l'orange sert à agir** (boutons, étiquettes) et **le cyan sert à informer** (télémétrie, cadres). Le cyan reste minoritaire.

## Typographies (gratuites, licence OFL)

- **Chakra Petch** (Google Fonts) pour les titres, boutons et étiquettes, souvent en MAJUSCULES : un style technique et anguleux.
- **Inter** pour le texte courant.

## Logo

`assets/brand/logo.svg` est un écrou hexagonal qui contient un quadricoptère vu de dessus, avec un corps en engrenage (pour la technologie) et une caméra FPV cyan au centre. Le nom s'écrit **CRARI** en blanc et **TOWN** en orange.

## Formes et motifs

- **Coins biseautés** sur les boutons, les cartes et les fenêtres, comme une plaque de métal découpée.
- **Coins de cadrage cyan** et lignes de télémétrie (`MC 26.3 · MODS 47`) pour rappeler l'écran des lunettes FPV.
- **Quadrillage de plan technique** très discret en fond de la barre latérale.
- **Illustrations** : silhouettes d'usines en blocs, engrenages orange, fenêtres éclairées, fumée, ciel du crépuscule et drones avec une traînée de vitesse.

## Pour les vidéos et réseaux

- **Miniatures** : fond carbone ou capture d'écran assombrie, texte en Chakra Petch blanc avec un mot en orange, coins de cadrage cyan dans les angles.
- **Shorts et TikTok** : reprendre l'OSD cyan en incrustation pendant les vols de drones (vitesse, altitude). C'est la signature visuelle de la chaîne.

## Fichiers

- `assets/brand/logo.svg` : logo vectoriel, qui sert aussi de source pour `assets/icon.png`.
- `assets/brand/gen-art.js` : génère la bannière et les images d'actus en SVG (`node assets/brand/gen-art.js`).
- `pack/news/*.png` : bannière et images d'actus d'exemple.
- `assets/fonts/` : polices intégrées au launcher.
