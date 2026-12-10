# Launcher CrariTown

La direction artistique (couleurs, logo, polices) est décrite dans `DA.md`.

Tes amis installent le launcher **une seule fois**. Ensuite, à chaque clic sur **JOUER**, il :

1. renouvelle la connexion à leur compte Microsoft (sans leur redemander le mot de passe) ;
2. télécharge Minecraft, **Java** (aucune installation de Java à faire), puis **NeoForge** ;
3. synchronise les mods et les configs avec ta liste en ligne : il ajoute les nouveaux, met à jour ceux qui ont changé et **supprime ceux que tu as retirés** ;
4. lance le jeu et se connecte directement à ton serveur.

Le launcher se met aussi **à jour tout seul** quand tu publies une nouvelle version.

---

## 1. Mise en place (une seule fois)

**Ce qu'il te faut :** [Node.js 22](https://nodejs.org), [Git](https://git-scm.com) et un compte GitHub.

1. Sur GitHub, crée un dépôt **public**, par exemple `craritown-launcher`. Il doit être public pour que tes amis puissent télécharger les mods.
2. Mets le contenu de ce dossier dans ce dépôt, puis ouvre un terminal dedans et lance `npm install`.
3. Modifie **`launcher.config.json`** :
   ```json
   {
     "name": "CrariTown",            // nom affiché (fenêtre, raccourci, installateur)
     "id": "craritown",              // nom du dossier du jeu, sans espace : %APPDATA%\.craritown
     "accentColor": "#FF6B1A",       // orange de la marque
     "hudColor": "#22D3EE",          // cyan des infos façon HUD
     "nameHighlight": "Town",        // partie du nom écrite en orange
     "tagline": "Survie moddée · Technologie · Drones FPV",
     "github": { "owner": "TON_PSEUDO_GITHUB", "repo": "craritown-launcher", "branch": "main" }
   }
   ```
   *(Le JSON n'accepte pas les commentaires : ils sont là uniquement pour l'explication.)*
4. Si tu veux, remplace `assets/icon.png` par ton logo (PNG carré, 512×512 de préférence).
5. Modifie **`pack/pack.json`** (voir la partie 2).

## 1 bis. Discord : lien et « Joue à CrariTown »

Dans `launcher.config.json` :

```json
"discord": {
  "inviteUrl": "https://discord.gg/ton-invitation",
  "appId": "",
  "largeImage": "logo",
  "buttonLabel": "Rejoindre le Discord"
}
```

- **`inviteUrl`** : ton lien d'invitation **permanent**. Dans Discord, crée l'invitation avec l'expiration réglée sur « Jamais ». Le bouton apparaît dans la barre latérale du launcher.
- **`appId`**, pour le Rich Presence, c'est-à-dire « Joue à CrariTown » sur le profil Discord de tes amis :
  1. Va sur **discord.com/developers/applications**, puis *New Application* et nomme-la **CrariTown**. Ce nom s'affiche tel quel sur les profils.
  2. Copie l'**Application ID** dans `appId`.
  3. Dans *Rich Presence → Art Assets*, ajoute `assets/icon.png` avec le nom **`logo`**. L'image peut mettre quelques minutes à apparaître.
- Si `appId` est vide, ou si le joueur n'a pas Discord ouvert, le launcher fonctionne normalement, sans Rich Presence.
- Le statut du serveur (en ligne, joueurs connectés, latence) s'affiche tout seul à partir de l'adresse de `pack/pack.json`. Il n'y a rien à configurer.

## 2. Configurer le modpack : `pack/pack.json`

| Champ | Rôle |
|---|---|
| `packVersion` | Ton numéro de version du modpack (affiché dans le launcher) |
| `minecraft` | `26.3` |
| `neoforge` | Version **exacte** de NeoForge, identique à celle de ton serveur (ex. `26.3.0.1-beta`). Tu la trouves sur neoforged.net. |
| `server` | Adresse et port. Avec `autoConnect: true`, le jeu se connecte directement au serveur. |
| `memory.recommended` | RAM proposée par défaut, en Mo (6144 = 6 Go) |
| `keepPlayerChanges` | Fichiers copiés seulement à la première installation (ex. `options.txt`), pour que les joueurs gardent leurs réglages |
| `banner` | Grande image en haut de l'accueil (ex. `news/banner.png`) |
| `news` | Les actualités de l'accueil (voir partie 2 bis) |

Ensuite, place les fichiers dans **`pack/files/`** en reproduisant l'arborescence du jeu :

```
pack/files/
├── mods/            ← tes .jar (mods client + communs, pas les mods uniquement serveur)
├── config/          ← configs à imposer (facultatif)
├── resourcepacks/   ← facultatif
└── options.txt      ← facultatif
```

## 2 bis. La page d'actualités

La **première** actu de la liste est mise en avant en grand, et les suivantes s'affichent en cartes. Un clic ouvre l'article complet.

```json
"banner": "news/banner.png",
"news": [
  {
    "title": "La saison 2 commence ce week-end !",
    "tag": "Annonce",
    "date": "10/12/2026",
    "image": "news/saison2.png",
    "body": "Texte de l'article.\n\n**Au programme :**\n- Ouverture samedi à 20h\n- Reset des mondes",
    "link": "https://discord.gg/ton-invitation",
    "linkLabel": "Rejoindre le Discord"
  }
]
```

- **Images** : mets-les dans `pack/news/` (PNG ou JPG, idéalement en 16:9 et sous 500 Ko). Tu peux aussi donner un lien `https://…` direct vers une image.
- **Mise en forme** : `**gras**`, des lignes qui commencent par `- ` pour faire une liste, et `\n` pour passer à la ligne.
- `tag`, `date`, `image`, `link` et `linkLabel` sont facultatifs. Le lien s'ouvre dans le navigateur.
- Pour publier une actu : modifie `pack.json`, puis `npm run pack` et `git push`. Pas besoin de recompiler le launcher.
- Les images d'exemple fournies sont à remplacer par les tiennes. Des captures d'écran de ton serveur rendent très bien.

## 2 ter. L'écran titre du jeu

L'écran titre aux couleurs CrariTown (logo, fond animé, bouton **REJOINDRE CRARITOWN**, statut du serveur) est fait avec **FancyMenu** et se trouve dans `pack/files/config/fancymenu/`. Pour le retoucher en jeu (**Ctrl + Alt + C** sur l'écran titre) ou régénérer les images, voir `tools/title-screen/README.md`.

## 3. Publier une mise à jour du modpack

À chaque modification (ajout, suppression ou mise à jour d'un mod) :

```bash
npm run pack                 # régénère pack/manifest.json
git add -A
git commit -m "Modpack 1.0.1"
git push
```

C'est tout. Au prochain clic sur **JOUER**, tes amis reçoivent les changements. Attends parfois 5 minutes : GitHub garde les fichiers en cache pendant ce délai.

💡 `npm run pack` vérifie chaque mod sur **Modrinth**. Quand un mod y est disponible, il est téléchargé directement depuis Modrinth et n'est pas envoyé sur GitHub : le script l'ajoute lui-même à `pack/.gitignore`. Ton dépôt reste ainsi léger. Les mods de CurseForge et tes fichiers de config passent par GitHub. Limite : 95 Mo par fichier.

## 4. Compiler le launcher et le distribuer

Le fichier `.exe` est compilé **automatiquement par GitHub**, sans que tu aies besoin de Windows :

```bash
git tag v1.0.0
git push --tags
```

Après 3 à 5 minutes, l'installateur `CrariTown-Setup-1.0.0.exe` apparaît dans l'onglet **Releases** de ton dépôt. Envoie ce lien à tes amis.

Pour modifier **le launcher lui-même** (son interface ou son code), crée un nouveau tag (`v1.0.1`…). Les launchers déjà installés téléchargent la mise à jour et proposent de redémarrer.
➜ Pour une simple mise à jour des mods, il n'y a **pas besoin** de nouveau tag. Un `git push` suffit.

Pour tester sur ton PC sans compiler : `npm start`.

## 5. Bon à savoir

- **Avertissement Windows SmartScreen** : le `.exe` n'est pas signé (un certificat coûte environ 100 à 300 €/an). Au premier lancement, tes amis doivent cliquer sur *Informations complémentaires* puis *Exécuter quand même*.
- **Comptes** : il faut un compte Microsoft qui possède Minecraft Java Edition. Les comptes « crack » ne sont pas pris en charge.
- **Dossier du jeu** : `%APPDATA%\.craritown`. Il est séparé du `.minecraft` officiel, donc aucun risque de mélange. Les mondes solo, les captures d'écran et les logs s'y trouvent.
- **Mods perso des joueurs** : ils peuvent ajouter leurs propres mods dans le dossier `mods` (*Paramètres → Ajouter mes mods*). Le launcher retient les fichiers qu'il a installés lui-même et ne met à jour ou ne supprime que ceux-là. Les mods ajoutés à la main ne sont jamais touchés. S'il y a un conflit, comme deux versions d'un même mod qui font planter le jeu, c'est au joueur de retirer la sienne.
- **En cas de problème** : *Paramètres → Réparer l'installation* vérifie et retélécharge tout. Les logs se trouvent dans *Logs* (`launcher.log` et `game-output.log`).

## Structure du projet

```
launcher.config.json        ← nom, couleur, dépôt GitHub
pack/pack.json              ← versions, serveur, nouveautés
pack/files/                 ← mods et configs
pack/manifest.json          ← généré par `npm run pack` (ne pas modifier à la main)
src/main.js                 ← processus principal (installation et lancement)
src/core/                   ← téléchargements, Minecraft, Java, NeoForge, mods, compte Microsoft
src/ui/                     ← interface (HTML/CSS/JS)
tools/build-pack.js         ← générateur du manifeste
.github/workflows/build.yml ← compilation automatique du .exe
```
