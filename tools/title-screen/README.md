# Écran titre CrariTown (FancyMenu)

L'écran titre du jeu est fait avec **FancyMenu** (+ ses dépendances **Konkrete** et **Melody**), installés par le launcher comme les autres mods.
Tout ce qu'il faut est dans `pack/files/config/fancymenu/` :

| Fichier | Rôle |
|---|---|
| `customization/craritown_title_screen.txt` | La mise en page de l'écran titre |
| `customizablemenus.txt` | Active la personnalisation de l'écran titre |
| `options.txt` | Réglages FancyMenu : pas de barre d'édition chez les joueurs, boutons CrariTown dans **tous** les menus, fond `bg_menu.jpg` dans les sous-menus |
| `assets/craritown/` | Images : fond, drones, logo, boutons, coins OSD |

Ce que fait l'écran titre :
- **REJOINDRE CRARITOWN** connecte directement à `craritown.hosterfy.eu:25565`.
- Solo, Multijoueur, Mods, Options et Quitter, habillés aux couleurs CrariTown. Realms, Langue, Accessibilité, Amis, le logo Minecraft et le texte jaune sont masqués.
- En bas à gauche, le statut du serveur en direct : **EN LIGNE · joueurs · ping**, ou **SERVEUR HORS LIGNE**.
- Les drones bougent légèrement avec la souris (parallaxe).

## Retoucher l'écran titre en jeu

1. Sur l'écran titre, appuie sur **Ctrl + Alt + C** pour afficher la barre FancyMenu.
2. *Personnalisation → Modifier la mise en page actuelle* : tu déplaces, redimensionnes et changes les éléments à la souris, puis tu enregistres.
3. Copie les fichiers modifiés de `%APPDATA%\.craritown\config\fancymenu\` vers `pack/files/config/fancymenu/`, puis `npm run pack`, commit et push.

⚠️ Sans l'étape 3, le launcher remet la version du dépôt au prochain lancement.

## Régénérer les images

```bash
node tools/title-screen/scene.js /tmp/ts            # SVG du fond, des drones et du voile
node tools/title-screen/render.js /tmp/ts bg-base.svg bg-drones.svg bg-shade.svg   # PNG (Playwright)
node tools/title-screen/logo.js /tmp/ts             # logo.png et osd_telemetry.png
python3 tools/title-screen/tex.py /tmp/ts           # textures des boutons et coins OSD (pixel art)
python3 tools/title-screen/make_layout.py pack/files/config/fancymenu/customization/craritown_title_screen.txt
```

Conversions utilisées : `bg-base.png` → `bg_base.jpg` (qualité 92), `bg-shade.png` réduit en 640×360, `logo.png` et `osd_telemetry.png` rognés (`convert x.png -trim +repage x.png`), `bg_menu.jpg` = `bg_base.jpg` en 1280×720, flou 6 et assombri à 55 %.
