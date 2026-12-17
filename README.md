# Aero Launcher

A console-style game launcher for your PC. It puts your Steam games, Xbox app / PC Game Pass games, PC games and emulated games in one place, with real box art, console boxes, music and full controller support.

**Customisation is the main idea.** Pick a home screen style, then change its colours, background, tiles, sounds, start-up screen and more, or save your own layout.

## Download

Go to **[Releases](https://github.com/cheddarcheecks/aero-launcher/releases/latest)** and download the one for your computer:

| Computer | Download | How to start it |
|---|---|---|
| Windows 10 / 11 | `Aero-Launcher-Windows.zip` | Unzip it, open the folder, run **Aero Launcher.exe**. If Windows says "Windows protected your PC", click **More info → Run anyway** (the app isn't signed). |
| Mac (M1/M2/M3/M4) | `Aero-Launcher-Mac-AppleSilicon.zip` | Unzip, drag **Aero Launcher** to Applications, then right-click it → **Open** the first time. |
| Mac (Intel) | `Aero-Launcher-Mac-Intel.zip` | Same as above. |
| Linux / Steam Deck | `Aero-Launcher-Linux.tar.gz` | Extract it and run `./aero-launcher`. |
| Android phone / tablet | `Aero-Launcher-for-Android.apk` | Open it on your phone and allow installing from this source. |

**Mac with Homebrew:**

```
brew tap cheddarcheecks/aero-launcher https://github.com/cheddarcheecks/aero-launcher
brew install --cask aero-launcher
```

## What it does

- **Your games, sorted for you:** Steam, Xbox app and Game Pass (installed or not), PC game folders, shortcuts, and emulated games from every PlayStation, Nintendo and Xbox console. Aero works out which console each game file is for.
- **Covers automatically:** box art for every game, including shortcuts, fitted to each console's case shape.
- **13 home screen styles:** Aero Original, PS5, PS4, PS3, Switch, Xbox One, Xbox 360 and Wii styles, plus Game Shelf, Arcade Wheel, Minimal, Library Grid and Cinema. Each one has all the features, dark mode, its own sounds and start-up screen, and the same customisation as the console it's based on. (All logos are Aero's own; no console makers' logos, sounds or artwork are included.)
- **Customise everything:** Settings → Home Screen. Colours, backgrounds (photo or video), tile size, animations, clock, button hints, sound packs or your own sounds, and "Save as my own layout".
- **Music:** set a song for any game or box, use songs from your Music folder and Steam soundtracks you own automatically, play official soundtracks through Spotify (Premium), or turn on Aero's own royalty-free tunes.
- **Controller first:** everything works with a DualSense, Xbox or 8BitDo controller. Hold **Select + Start** to close an emulated game and come back. **Select + RB** takes a screenshot and **Select + LB** saves the last 30 seconds (through Xbox Game Bar).
- **Store:** deals and prices from Steam, Epic, Microsoft Store and authorised sellers (Humble, Fanatical, Green Man Gaming…), plus the Game Pass catalogue. Buying always happens on the store's own site.
- **Find all my games:** one button (Settings → Consoles) looks through every drive for console games, emulators and PC games and adds them.
- **Profile pictures**, **console boxes on every home screen style**, a **button guide** on every style, and a **countdown to cancel** when you start a game.
- **Smooth mode** for slower PCs (Settings → General → Effects), picked automatically.
- **Achievement pop-ups:** a small corner pop-up with a chime when you unlock a Steam or RetroAchievements achievement.
- **Share layouts:** Settings → Home Screen → Share this layout saves an `.aerolayout` file (with your photo background and sounds) that anyone can import.
- **Automatic updates:** Aero checks this repo for new versions and updates itself, keeping your settings and a backup of the old version.
- **Phone:** the Android app can put any game on your phone's home screen (📌 Home screen on the game).
- **More:** Pick a game for me, backlog (Playing / Finished / 100%), how long to beat, game news and update badges, session timer, profiles, save backups (OneDrive / Google Drive), virus checks with Microsoft Defender, emulator set-up guides, phone remote and an optional AI helper that runs on your own PC.

Every feature can be turned off in Settings.

## Emulators, BIOS and games

Aero Launcher recommends emulators and links to their official websites. It **never** downloads games, BIOS, firmware or keys. Dump those from consoles and games you own.

## Running from the source code

```
npm install
npx electron .
```

## Credits and licence

Code: MIT licence (see `LICENSE`). Console photos come from Wikimedia Commons; authors and licences are listed in `src/renderer/consoles/CREDITS.txt`. Covers are downloaded when you use the app from libretro thumbnails, GameTDB, Steam and the Microsoft Store and aren't included here.

PlayStation, Xbox, Nintendo, Switch, Wii, Steam and other names belong to their owners. Aero Launcher isn't connected with or endorsed by any of them; the style names only describe what each layout looks like.
