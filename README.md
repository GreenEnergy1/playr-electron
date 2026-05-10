# Playr

Playr is a minimalist desktop music player for people who want their music without the noise around it.

No feeds. No recommendations. No accounts. No visual clutter. Choose a folder, press play, and let the app get out of the way.

Current version: `2.0.1`

## What It Is

Playr is built around a simple idea: your local music library should feel immediate, quiet, and yours.

Open one folder and Playr turns it into a small, focused listening space. It remembers where you left off, keeps your queue intact, restores your theme, and brings you back to the track you were playing. The interface stays intentionally restrained: album art, playback controls, search, and a queue that does exactly what it needs to do.

## Why Playr

- Zero-distraction listening with no ads, feeds, popups, or cloud features
- Local-first playback from the music folders already on your machine
- A persistent queue that survives app restarts
- Fast library browsing by tracks, artists, and albums
- Light and dark themes designed to stay soft in the background
- Fullscreen mode when you want the music to take over the room

## Features

- Open a local music folder and scan supported audio files
- Search by title, artist, album, or filename
- Build a queue from tracks, artists, or albums
- Drag, reorder, and remove queued tracks
- Play, pause, skip, shuffle, and loop
- Show album art and metadata when available
- Restore the last folder, queue, track, playback position, theme, shuffle, and loop mode
- Use keyboard shortcuts, media keys, and Windows taskbar playback controls

## Supported Audio Formats

Playr scans folders for:

`aac`, `aiff`, `alac`, `flac`, `m4a`, `mp3`, `ogg`, `opus`, `wav`, `webm`, and `wma`

## Getting Started

Install dependencies:

```bash
npm install
```

Start the app in development:

```bash
npm start
```

Build the app:

```bash
npm run dist
```

Build for a specific platform:

```bash
npm run dist:win
npm run dist:mac
npm run dist:linux
```

The Linux build creates `deb` and `rpm` packages.

Build all configured platforms:

```bash
npm run dist:all
```

Create an unpacked build:

```bash
npm run pack
```

> macOS packages should be built on macOS for the most reliable signing, notarization, and installer output.

## Project Structure

```text
.
|-- index.html      # App markup
|-- style.css       # Player styling and themes
|-- renderer.js     # UI, queue, playback, metadata, and shortcuts
|-- main.js         # Electron window, folder scanning, and persistence
|-- preload.js      # Electron preload entry
|-- index.js        # App entry point
`-- package.json    # Scripts, dependencies, and build config
```

## Author

Joel Kajubi

## License

ISC
