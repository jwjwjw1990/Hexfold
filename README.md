# Hexfold

Fold matching hexagons until the board is clear. Plain HTML, CSS and JavaScript: no build step, no dependencies.
Open `index.html` in a browser, or put the folder on any static host.

## Rules

- Fold a tile onto any neighbour of the same colour. The two become one tile of the next colour, in the place you folded onto.
- White > yellow > light orange > dark orange > red in the first palette. Every palette is one colour family that runs from light to deep. Two tiles of the last colour disappear together.
- Cleared cells stay empty, so a tile can end up stuck: every neighbour is empty or has a higher colour. It gets an
  exclamation mark, and then it is undo or restart. A balloon explains this the first time, and when the tile is tapped.
  A level can also be lost without a stuck tile; Hint tells.
- A locked tile cannot fold or be folded onto until the colour on its lock is off the board. Once open, it stays open.
- A seam (a low wall between two tiles) blocks folds across that edge. It is only visible while there is a tile on both sides:
  once one of them is gone it fades away, and Undo brings it back.
- An arrow tile only folds in the two directions of its arrows, and others can only fold onto it along that same line. The level's own solution uses one of them, so it doubles
  as a hint. Once something is folded onto it, it is an ordinary tile.
- A wild tile matches any colour except another wild, and acts as that colour.
- Levels with fewer colours use the end of the chain, so the last colour is always the one that disappears.

**Classic**: endless levels, a new biome with its own palette every ten. Undo is free.
**Countdown**: folds and cleared boards earn time; the run ends at zero. Undo gives back the time that fold earned.

**Hints**: at most 3, and one comes back every hour, also while the game is closed (`HF.HINTS` in `src/config.js`). Free: asking again in
the same position, and hearing that the board can't be cleared any more. In Countdown a hint costs time instead, without a limit.

**Level 0** is a guided tutorial. New players are asked on their first visit; later it is in How to play and tile 0 of the first biome in Levels.

**Settings** (hexagon icon, top right): sound effects, music in the menu and while playing, numbers on the tiles,
animations, starting the next level by itself after a perfect one (on by default; the speed is `HF.AUTO_NEXT` in
`src/config.js`), a code to move progress to another device or app (it only adds, never removes), and a switch for every element (locks, seams, arrow tiles, wild tiles, gold ring) that applies to all levels. The numbers are
for playing without relying on colour: each colour has a fixed value (1, 2, 4, 8, 16) and two tiles add up to the next.

The selected tile has an outline, with an arrow on its border towards every neighbour it can fold onto; the arrows
fade in as they move out from within the tile. On an arrow tile
its own arrows move to the border for this, one towards an empty cell fades away, and one towards a tile that does not match turns grey and wobbles.

Controls: tap two tiles or swipe. Keyboard: arrows, Enter, Z undo, H hint, R restart, Esc menu.

## Where things are

| File | What |
| --- | --- |
| `src/config.js` | Countdown times, difficulty curve, palettes. Start here to tweak. |
| `src/core.js` | Rules, solver, level generator (no DOM) |
| `src/render.js` | Canvas drawing and animation |
| `src/game.js` | Screens, input, saved progress, tuning panel |
| `src/dev.js` | Temporary dev menu. Remove its line in `index.html` to take it out. |
| `src/tutorial.js` | Level 0: its board and the text of every step |
| `src/intro.js` | Balloon that explains a new element, with its texts |
| `src/eggs.js` | The easter egg on the title: its texts and what it does |
| `src/world.js` | The secret level: the map of the world and its palette. New colours: `node tests/make-world.js [seed] [traps] [colours]` |
| `src/audio.js` | Synthesised sounds and music. Also plays when an iPhone is on silent (`A.media`). The tune is in `MUSIC`: tempo, volume, chords, notes. |
| `tests/core.test.js` | `node tests/core.test.js` replays the solution of several hundred boards |

## Easter egg

Press or type H-E-L-L-O on the title. Three things happen, in this order (`egg.next` in the saved progress):

- **A text**, with googly eyes on the empty tiles. The texts are in `TEXTS` in `src/eggs.js`: three characters above four, `@` = eyes.
- **Music**: one of three pieces (`PIECES` in `src/audio.js`). Afterwards the title is an instrument: tiles send out ripples,
  and it plays back what you played.
- **HELLO WORLD**: the title grows to eleven tiles, the last one a play button. It opens a secret level shaped like the world
  (`src/world.js`). It stays until you press play or any other button. The dev menu has a shortcut to the level.
  One outline with ten sets of colours; every visit has the next one (`egg.world`).

Once the world level has been opened (`egg.menu`), an egg button on the title screen has a menu with the world level, songs and greets.

## Tuning the countdown

Press **T** (or open `index.html?tune`) for live sliders. Your values are remembered in that browser.
"Copy as config" gives you a block to paste over `HF.COUNTDOWN` in `src/config.js`.

## Gold ring

The generator grows every level from one pair of tiles. One of the two is outlined in gold. If the player's very last fold
lands on it, the level's gold ring is earned and shown in the level menu. It can always be earned, because the
level's own solution ends there. The end screen then says PERFECT;
in every other case it says CLEARED and the ring falls apart. Undo is allowed. Hints only help to clear the board, they do not aim for the ring.

## When elements appear

The table `HF.ELEMENTS` in `src/config.js` says which elements each level has. Locks start at level 6, seams at 11,
arrow tiles at 21 and wild tiles at 31, each on their own. Pairs start at 42, three at once at 62, all four at 80.

## How levels are made

Back to front. The generator starts with the cleared board and undoes folds: it puts back a pair of the last colour, or
splits a tile into two of the previous colour, until there are enough tiles. Read forwards, that is a solution, so every
level can be cleared. A lock always waits for a colour that comes before its own tile in the chain, which means locks
change the order you work in but can never make a level impossible.

The other elements are added to a finished board without breaking that solution: seams only on edges it never crosses,
arrows only along the line it folds, and a wild tile only in place of an ordinary one.

Difficulty is `risk` in `config.js`: the share of legal folds that quietly make the board impossible to finish. Several
boards are made per level and the one closest to the target is kept.

A level number always gives the same board, except that upright phone screens get a narrower version of larger levels.
Changing the difficulty curve or the generator changes the existing levels.

## On a phone

`android/` is a Gradle project that packs the game as an Android app, `com.beckmansdigital.hexfold`, without the dev menu.
It needs Android Studio with Android SDK 36. In PowerShell, in the `android` folder:

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
.\gradlew.bat assembleRelease   # the app to install: build/outputs/apk/release/hexfold-release.apk
.\gradlew.bat bundleRelease     # the file for Google Play: build/outputs/bundle/release/hexfold-release.aab
```

Connect the phone with USB debugging on and double-click `android/install.bat`, or copy the apk to the phone and open it.
Raise `versionCode` in `android/build.gradle` for every new version. Keep `hexfold.keystore` and its password private and
backed up: updates have to be signed with the same key.

**From the old app.** Until version 1.1 the app was `app.hexfold`, which Android sees as a different app. To take the progress along:

1. `.\gradlew.bat assembleRelease -PoldApp`, then `.\install.bat old`. This updates the old app and keeps its progress.
2. In the old app: Settings > Move your progress > Copy code.
3. Run `.\gradlew.bat assembleRelease` and `.\install.bat` for the new app, paste the code in the same place and press Add. Check it, then remove the old app.

## As a web app (iPhone, or any phone)

`webapp/hexfold` is the version to put online: no dev menu, installable on the home screen, works offline. Upload that
whole folder to a static host with https, such as Netlify. `node webapp/make-webapp.js` makes it again after changes.

On GitHub, `.github/workflows/pages.yml` does both by itself after every push to `main` (Settings > Pages > Source: GitHub
Actions has to be chosen once).

The Chakra Petch font in `fonts/` is under the SIL Open Font License.
