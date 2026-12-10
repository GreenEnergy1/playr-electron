# Playr — Electron Edition

**The original desktop iteration of Playr, a minimalist music player for a quieter listening experience.**

Playr is built around local music and simple playback. Open a folder, browse your tracks, make a queue, and listen—without feeds, recommendations, accounts, or unnecessary clutter.

> **Repository edition:** Electron  
> **Version recorded in package metadata:** 2.0.1  
> **Project status:** Earlier implementation / maintained as project history

This repository preserves the Electron-based implementation. The later desktop iteration moved to Tauri, and a full native Rust rewrite is being considered as a future direction.

## Features

- Scan and play music from a local folder.
- Browse tracks, artists, and albums.
- Search by title, artist, album, or filename.
- Build queues from tracks, artists, or albums.
- Drag, reorder, and remove queued tracks.
- Play, pause, skip, shuffle, and loop.
- Display album art and available metadata.
- Restore the previous folder, queue, track, playback position, theme, shuffle, and loop settings.
- Use keyboard shortcuts, media keys, and Windows taskbar playback controls.
- Switch between light and dark themes.
- Use fullscreen playback mode.

## Supported audio formats

The folder scanner recognizes:

`aac`, `aiff`, `alac`, `flac`, `m4a`, `mp3`, `ogg`, `opus`, `wav`, `webm`, and `wma`.

Actual playback support may vary depending on the file and platform.

## Requirements

- Node.js
- npm

Electron and the packaging tools are installed through the project's dependencies.

## Getting started

```bash
git clone https://github.com/GreenEnergy1/playr-electron.git
cd playr-electron
npm install
npm start
```

## Build and package

Create a packaged build for the current platform:

```bash
npm run pack
```

Build distributable installers:

```bash
npm run dist
```

Build for a specific platform:

```bash
npm run dist:win
npm run dist:mac
npm run dist:linux
```

Build all configured platforms:

```bash
npm run dist:all
```

The configured Linux targets are DEB and RPM packages. For the most reliable macOS signing and installer output, build on macOS.

## Architecture

The Electron main process manages the desktop window, folder scanning, and persistence. The renderer contains the player interface, queue behavior, playback interaction, metadata display, and keyboard shortcuts. A preload entry is included as the bridge layer.

```text
playr-electron/
├── index.html       # App markup
├── style.css        # Player styling and themes
├── renderer.js      # UI, queue, playback, metadata, shortcuts
├── main.js          # Electron window, scanning, persistence
├── preload.js       # Preload entry
├── index.js         # Application entry point
├── assets/          # Application assets
├── fonts/           # Bundled fonts
├── build/           # Packaging resources
└── package.json     # Scripts, dependencies, and build config
```

## Contributing

This repository is useful for maintaining and understanding the original Electron edition. Bug reports, documentation fixes, and focused maintenance contributions are welcome.

For substantial feature work, consider whether the change belongs in the newer [Tauri edition](https://github.com/GreenEnergy1/playr-tauri) instead. Please keep pull requests scoped, explain the rationale, and test the affected workflows.

## Project evolution

- **Electron edition (this repository):** original desktop implementation; uses Electron and its bundled Chromium runtime.
- **Tauri edition:** later implementation, with a Rust native host and system webview.
- **Native Rust rewrite:** possible future direction, not yet described as an existing release.

## Author

Joel Kajubi

## License

This repository is licensed under the [ISC License](LICENSE).
