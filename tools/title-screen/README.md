# Écran titre CrariTown (FancyMenu)

L'écran titre du jeu est fait avec **FancyMenu** (+ ses dépendances **Konkrete** et **Melody**), installés par le launcher comme les autres mods.
Tout ce qu'il faut est dans `pack/files/config/fancymenu/` :

| Fichier | Rôle |
|---|---|
| `customization/craritown_title_screen.txt` | La mise en page de l'écran titre |
| `customizablemenus.txt` | Active la personnalisation de l'écran titre |
| `options.txt` | Réglages FancyMenu : pas de barre d'édition chez les joueurs, boutons CrariTown dans **tous** les menus, fond `bg_menu.jpg` dans les sous-menus |
| `assets/craritown/` | Images : fond peint, logo, boutons, coins OSD |

Ce que fait l'écran titre :
- **REJOINDRE CRARITOWN** connecte directement à `craritown.hosterfy.eu:25565`.
- Solo, Multijoueur, Mods, Options et Quitter, habillés aux couleurs CrariTown. Realms, Langue, Accessibilité, Amis, le logo Minecraft et le texte jaune sont masqués.
- En bas à gauche, le statut du serveur en direct : **EN LIGNE · joueurs · ping**, ou **SERVEUR HORS LIGNE**.
- Le fond peint (`assets/brand/key-art.jpg`, généré avec Canva) bouge légèrement avec la souris (parallaxe).

## Retoucher l'écran titre en jeu

1. Sur l'écran titre, appuie sur **Ctrl + Alt + C** pour afficher la barre FancyMenu.
2. *Personnalisation → Modifier la mise en page actuelle* : tu déplaces, redimensionnes et changes les éléments à la souris, puis tu enregistres.
3. Copie les fichiers modifiés de `%APPDATA%\.craritown\config\fancymenu\` vers `pack/files/config/fancymenu/`, puis `npm run pack`, commit et push.

Depuis le 11/12/2026, la disposition du dépôt est celle retouchée en jeu par Thomas : c'est elle qui fait foi. `make_layout.py` ne sert plus qu'à repartir de zéro (il écraserait ces retouches).

⚠️ Sans l'étape 3, le launcher remet la version du dépôt au prochain lancement.

## Changer le fond

Le fond vient de `assets/brand/key-art.jpg` (illustration Canva, 2720×1536). Pour en mettre un autre :

```bash
convert nouveau-fond.png -resize 2560x1440^ -gravity center -extent 2560x1440 -quality 90 pack/files/config/fancymenu/assets/craritown/bg_base.jpg
convert pack/files/config/fancymenu/assets/craritown/bg_base.jpg -resize 1280x720 -blur 0x6 -fill '#0B0E13' -colorize 55% -quality 88 pack/files/config/fancymenu/assets/craritown/bg_menu.jpg
```

## Régénérer les images vectorielles (ancien fond, logo, boutons)

```bash
node tools/title-screen/scene.js /tmp/ts            # SVG du fond, des drones et du voile
node tools/title-screen/render.js /tmp/ts bg-base.svg bg-drones.svg bg-shade.svg   # PNG (Playwright)
node tools/title-screen/logo.js /tmp/ts             # logo.png et osd_telemetry.png
python3 tools/title-screen/tex.py /tmp/ts           # textures des boutons et coins OSD (pixel art)
python3 tools/title-screen/make_layout.py pack/files/config/fancymenu/customization/craritown_title_screen.txt
```

Conversions utilisées : `bg-base.png` → `bg_base.jpg` (qualité 92), `bg-shade.png` réduit en 640×360, `logo.png` et `osd_telemetry.png` rognés (`convert x.png -trim +repage x.png`), `bg_menu.jpg` = `bg_base.jpg` en 1280×720, flou 6 et assombri à 55 %.
