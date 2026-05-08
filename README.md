# Playr

Playr is a minimalist desktop music player built with Electron. It lets you choose a local music folder, builds a queue from supported audio files, reads track metadata, and gives you a focused player interface for listening from your own library.

## Features

- Open a local music folder and automatically load supported audio files
- Drag and drop audio files into the queue
- Play, pause, skip, shuffle, and loop tracks
- Search the current queue by title, artist, or filename
- View album art and metadata when available
- Reorder and remove tracks from the queue
- Fullscreen player view
- Light and dark themes with saved preferences
- Remembers the last selected folder and current track
- Keyboard shortcuts and media key support
- Windows taskbar playback controls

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

The Linux build creates `AppImage`, `deb`, and `rpm` packages.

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
