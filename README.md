# Game Library

[Open the library](https://stefandev-git.github.io/game-library/)

This repository contains the playable GitHub Pages builds. The two games have independent engines and asset folders.

| Game | Engine and game files | Play |
| --- | --- | --- |
| The Music Room | [Music Room](music-room/) bundles its own engine and Three.js in `assets/music-room.*.js` alongside its recordings and artwork. | [The Music Room](https://stefandev-git.github.io/game-library/music-room/) |
| 3D fantasy | [Dawnage](fantasy/engine/) powers the four [world packages](fantasy/worlds/). Each world has its own scripts, artwork and save slots. | [Blackthorn](https://stefandev-git.github.io/game-library/blackthorn/), [Harthwick](https://stefandev-git.github.io/game-library/harthwick/), [Greenhollow](https://stefandev-git.github.io/game-library/dawnmere/), [Saltwind Cay](https://stefandev-git.github.io/game-library/saltwind/) |

The existing world URLs open their launchers. The library provides navigation, previews and offline downloads. The service worker records each package's files and version separately. Greenhollow is a standalone village prototype. If you previously downloaded Highvale, open the library online and download Greenhollow for offline play.

## Checking a release

Run `node tests/check-games.cjs` from this checkout. It checks each game's launch files, asset paths, sizes and checksums against the offline catalog. It needs only Node.js.

For a fantasy release, leave `music-room/` and its download entry unchanged. For a Music Room release, leave `fantasy/`, the world launchers and their download entries unchanged. The library page and service worker carry the updated build labels, sizes and download details.
