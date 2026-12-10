# Playr Electron Architecture

This document describes the Electron implementation in this repository, the original desktop edition of Playr.

## Runtime layers

- **Electron main process (`main.js`):** desktop window lifecycle, local folder scanning, and persistence.
- **Preload (`preload.js`):** entry point for exposing the intended bridge between the desktop runtime and renderer.
- **Renderer (`renderer.js`):** player UI behavior, library and queue interaction, playback controls, metadata display, and keyboard shortcuts.
- **Markup and styling (`index.html`, `style.css`):** interface structure and presentation.
- **Application entry (`index.js`):** launches the Electron application.
- **Packaging resources (`assets/`, `fonts/`, `build/`):** app artwork, bundled fonts, and installer resources.

## Typical workflow

1. Electron launches the desktop window and loads the application interface.
2. The user selects a local music folder.
3. The main process scans files and provides library data to the renderer.
4. The renderer supports browsing, search, queue management, and playback interaction.
5. Session data is persisted so the app can restore the user's last listening state.

This is a high-level guide, not a stable IPC or internal API specification. Consult the source for current message names and payloads.

## Development and packaging

Install dependencies with `npm install`, then start with `npm start`.

The repository uses Electron and electron-builder. Packaging commands are documented in the root README. Platform-specific installer builds should be run and tested on their intended host systems.

## Project evolution

This Electron version is the original desktop iteration. The later [Tauri edition](https://github.com/GreenEnergy1/playr-tauri) uses a Rust host and the system webview. The future possibility of a full native Rust rewrite should not be confused with this repository's Electron architecture.
