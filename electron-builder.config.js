// Configuration de la compilation (.exe). Tout est lu depuis launcher.config.json.
const config = require('./launcher.config.json');

module.exports = {
  appId: `fr.${config.id}.launcher`,
  productName: config.name,
  directories: { output: 'dist' },
  // @kmamal/sdl (lecture de la radio) : binaire précompilé, à garder hors de l'archive asar et à ne pas recompiler.
  asarUnpack: ['node_modules/@kmamal/sdl/dist/**'],
  npmRebuild: false,
  files: ['src/**', 'assets/**', 'launcher.config.json', 'package.json', '!pack/**', '!tools/**', '!assets/brand/**'],
  win: {
    target: [{ target: 'nsis', arch: ['x64'] }],
    icon: 'assets/icon.png',
    artifactName: '${productName}-Setup-${version}.${ext}',
  },
  nsis: {
    oneClick: true,
    perMachine: false,
    createDesktopShortcut: true,
    shortcutName: config.name,
  },
  publish: [{ provider: 'github', owner: config.github.owner, repo: config.github.repo, releaseType: 'release' }],
};
