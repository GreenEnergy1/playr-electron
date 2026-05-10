const { app, BrowserWindow, dialog, ipcMain, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

const audioExtensions = new Set(['.aac', '.aiff', '.alac', '.flac', '.m4a', '.mp3', '.ogg', '.opus', '.wav', '.webm', '.wma']);
const themeColors = {
  light: {
    background: '#f1ebdf',
    titleBar: '#f1ebdf',
    symbol: '#26211c'
  },
  dark: {
    background: '#18181a',
    titleBar: '#18181a',
    symbol: '#ffffff'
  }
};

function getConfigPath() {
  return path.join(app.getPath('userData'), 'playr-config.json');
}

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(getConfigPath(), 'utf8'));
  } catch {
    return {};
  }
}

function writeConfig(config) {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(getConfigPath(), JSON.stringify(config, null, 2));
}

function normalizeTheme(theme) {
  return theme === 'dark' ? 'dark' : 'light';
}

function getThemeColors(theme) {
  return themeColors[normalizeTheme(theme)];
}

function applyWindowTheme(win, theme) {
  if (!win || win.isDestroyed()) return;

  const colors = getThemeColors(theme);
  win.setBackgroundColor(colors.background);

  if (process.platform === 'win32' && typeof win.setTitleBarOverlay === 'function') {
    win.setTitleBarOverlay({
      color: colors.titleBar,
      symbolColor: colors.symbol,
      height: 32
    });
  }
}

function getAudioFiles(folderPath) {
  const files = [];

  function walk(currentPath) {
    for (const entry of fs.readdirSync(currentPath, { withFileTypes: true })) {
      const entryPath = path.join(currentPath, entry.name);

      if (entry.isDirectory()) {
        walk(entryPath);
        continue;
      }

      if (entry.isFile() && audioExtensions.has(path.extname(entry.name).toLowerCase())) {
        files.push({
          name: path.relative(folderPath, entryPath),
          path: entryPath
        });
      }
    }
  }

  walk(folderPath);
  return files.sort((a, b) => a.name.localeCompare(b.name));
}

function loadFolder(folderPath) {
  if (!folderPath || !fs.existsSync(folderPath)) {
    return { folderPath: '', files: [] };
  }

  return {
    folderPath,
    files: getAudioFiles(folderPath)
  };
}

function createWindow() {
  const theme = normalizeTheme(readConfig().theme);
  const colors = getThemeColors(theme);
  const win = new BrowserWindow({
    width: 900,
    height: 640,
    minWidth: 380,
    minHeight: 560,
    icon: path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    backgroundColor: colors.background,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: colors.titleBar,
      symbolColor: colors.symbol,
      height: 32
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: true,
      contextIsolation: false
    }
  });
  applyWindowTheme(win, theme);
  win.loadFile('index.html');
  win.webContents.on('did-finish-load', () => {
    win.webContents.setZoomFactor(1);
  });
  return win;
}

app.whenReady().then(() => {
  ipcMain.handle('select-music-folder', async (event) => {
    const currentWindow = BrowserWindow.fromWebContents(event.sender);
    const config = readConfig();
    const result = await dialog.showOpenDialog(currentWindow, {
      title: 'Choose music folder',
      defaultPath: config.lastFolderPath,
      properties: ['openDirectory']
    });

    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true, folderPath: config.lastFolderPath || '', files: [] };
    }

    const folderPath = result.filePaths[0];
    writeConfig({
      ...config,
      lastFolderPath: folderPath,
      lastTrackPath: '',
      queueTrackPaths: [],
      currentTime: 0
    });
    return { canceled: false, ...loadFolder(folderPath) };
  });

  ipcMain.handle('load-last-music-folder', () => {
    const config = readConfig();
    return {
      ...loadFolder(config.lastFolderPath),
      lastTrackPath: config.lastTrackPath || '',
      queueTrackPaths: Array.isArray(config.queueTrackPaths) ? config.queueTrackPaths : [],
      currentTime: Number.isFinite(config.currentTime) ? config.currentTime : 0
    };
  });

  ipcMain.handle('load-theme', () => {
    const config = readConfig();
    return normalizeTheme(config.theme);
  });

  ipcMain.handle('save-theme', (event, theme) => {
    const config = readConfig();
    const nextTheme = normalizeTheme(theme);
    writeConfig({ ...config, theme: nextTheme });
    applyWindowTheme(BrowserWindow.fromWebContents(event.sender), nextTheme);
    return nextTheme;
  });

  ipcMain.handle('clear-remembered-folder', () => {
    const config = readConfig();
    writeConfig({
      ...config,
      lastFolderPath: '',
      lastTrackPath: '',
      queueTrackPaths: [],
      currentTime: 0
    });
    return true;
  });

  ipcMain.handle('save-current-track', (event, trackPath) => {
    const config = readConfig();
    writeConfig({ ...config, lastTrackPath: trackPath || '' });
    return true;
  });

  ipcMain.handle('save-queue-state', (event, queueState) => {
    const config = readConfig();
    const queueTrackPaths = Array.isArray(queueState?.queueTrackPaths)
      ? queueState.queueTrackPaths.filter(trackPath => typeof trackPath === 'string' && trackPath)
      : [];
    const currentTime = Number.isFinite(queueState?.currentTime)
      ? Math.max(0, queueState.currentTime)
      : 0;

    writeConfig({
      ...config,
      queueTrackPaths,
      lastTrackPath: queueState?.lastTrackPath || '',
      currentTime
    });
    return true;
  });

  ipcMain.handle('load-playback-state', () => {
    const config = readConfig();
    return {
      isShuffling: Boolean(config.isShuffling),
      isLooping: Boolean(config.isLooping),
      loopMode: config.loopMode || (config.isLooping ? 'one' : 'off')
    };
  });

  ipcMain.handle('save-playback-state', (event, playbackState) => {
    const config = readConfig();
    const loopMode = ['off', 'one', 'all'].includes(playbackState?.loopMode)
      ? playbackState.loopMode
      : (playbackState?.isLooping ? 'one' : 'off');
    const nextPlaybackState = {
      isShuffling: Boolean(playbackState?.isShuffling),
      isLooping: loopMode !== 'off',
      loopMode
    };
    writeConfig({ ...config, ...nextPlaybackState });
    return nextPlaybackState;
  });

  // --- Windows Taskbar Mini Player Support ---
  ipcMain.handle('update-media-metadata', (event, metadata) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return;
    
    // Windows: Set overlay icon for taskbar (album art)
    if (process.platform === 'win32' && metadata.artwork) {
      try {
        const img = nativeImage.createFromPath(metadata.artwork);
        if (img && !img.isEmpty()) {
          win.setOverlayIcon(img, metadata.title || 'Playing');
        }
      } catch (err) {
        console.log('Could not set overlay icon:', err.message);
      }
    }
    return true;
  });

  // Taskbar thumbnail buttons for Windows (play, pause, next, previous)
  ipcMain.handle('setup-taskbar-buttons', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed() || process.platform !== 'win32') return;
    
    try {
      // Only set buttons without icons for better compatibility
      win.setThumbarButtons([
        { tooltip: 'Previous', click: () => win.webContents.send('taskbar-prev') },
        { tooltip: 'Play/Pause', click: () => win.webContents.send('taskbar-play-pause') },
        { tooltip: 'Next', click: () => win.webContents.send('taskbar-next') }
      ]);
    } catch (err) {
      // Silently fail - some systems may not support this
    }
    return true;
  });

  createWindow();
  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});
