// Basic renderer logic for MVP
const { ipcRenderer } = require('electron');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { parseBlob } = require('music-metadata-browser');
// Use a hidden Audio object for playback
const audio = new Audio();
audio.preload = 'auto';
audio.style.display = 'none';
const albumArt = document.getElementById('album-art');
const titleDiv = document.getElementById('title');
const artistDiv = document.getElementById('artist');
const queueDiv = document.getElementById('queue');
const playPauseBtn = document.getElementById('play-pause');
const fullscreenPlayer = document.getElementById('fullscreen-player');
const fullscreenCloseBtn = document.getElementById('fullscreen-close');
const fullscreenAlbumArt = document.getElementById('fullscreen-album-art');
const fullscreenTitleDiv = document.getElementById('fullscreen-title');
const fullscreenArtistDiv = document.getElementById('fullscreen-artist');
const fullscreenPlayPauseBtn = document.getElementById('fullscreen-play-pause');
const fullscreenNextBtn = document.getElementById('fullscreen-next');
const fullscreenPrevBtn = document.getElementById('fullscreen-prev');
const miniProgressBar = document.getElementById('mini-progress-bar');
const miniCurrentTimeLabel = document.getElementById('mini-current-time');
const miniDurationLabel = document.getElementById('mini-duration');
const progressBar = document.getElementById('progress-bar');
const currentTimeLabel = document.getElementById('current-time');
const durationLabel = document.getElementById('duration');
const nextBtn = document.getElementById('next');
const prevBtn = document.getElementById('prev');
const shuffleBtn = document.getElementById('shuffle');
const loopBtn = document.getElementById('loop');
const menuToggleBtn = document.getElementById('menu-toggle');
const menuPanel = document.getElementById('menu-panel');
const openFolderBtn = document.getElementById('open-folder');
const themeToggleBtn = document.getElementById('theme-toggle');
const themeToggleLabel = document.getElementById('theme-toggle-label');
// Open folder dialog when button is clicked
openFolderBtn.onclick = openMusicFolder;
let isScrubbing = false;

function applyTheme(theme) {
  document.body.dataset.theme = theme;
  localStorage.setItem('playr-theme', theme);
  const nextTheme = theme === 'dark' ? 'light' : 'dark';
  themeToggleLabel.textContent = `${nextTheme[0].toUpperCase()}${nextTheme.slice(1)} Theme`;
  themeToggleBtn.setAttribute('aria-label', `Switch to ${nextTheme} theme`);
}

async function loadSavedTheme() {
  const savedTheme = await ipcRenderer.invoke('load-theme');
  applyTheme(savedTheme);
}

async function toggleTheme() {
  const nextTheme = document.body.dataset.theme === 'dark' ? 'light' : 'dark';
  const savedTheme = await ipcRenderer.invoke('save-theme', nextTheme);
  applyTheme(savedTheme);
  closeMenu();
}

function setMenuOpen(isOpen) {
  menuPanel.classList.toggle('is-open', isOpen);
  menuPanel.setAttribute('aria-hidden', String(!isOpen));
  menuToggleBtn.setAttribute('aria-expanded', String(isOpen));
  menuToggleBtn.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
}

function toggleMenu() {
  setMenuOpen(!menuPanel.classList.contains('is-open'));
}

function closeMenu() {
  setMenuOpen(false);
}

function updatePlayPauseButton() {
  const isPlaying = !audio.paused;
  const label = isPlaying ? 'Pause' : 'Play';
  const icon = `<i class="fa-solid fa-${isPlaying ? 'pause' : 'play'}" aria-hidden="true"></i>`;

  [playPauseBtn, fullscreenPlayPauseBtn].forEach(button => {
    button.title = label;
    button.setAttribute('aria-label', label);
    button.innerHTML = icon;
  });
}

async function togglePlayPause() {
  if (audio.paused) {
    if (!audio.src && queue.length > 0) {
      await playTrack(currentIndex);
      return;
    }

    await audio.play();
  } else {
    audio.pause();
  }
}

// Handle folder selection and add all audio files to queue

// Helper to extract metadata for a file
async function getTrackMetadata(file) {
  try {
    const metadata = await parseBlob(file);
    const title = metadata.common.title || file.name;
    const artist = metadata.common.artist || '';
    return { title, artist };
  } catch {
    return { title: file.name, artist: '' };
  }
}

async function getTrackMetadataFromPath(filePath, fallbackName) {
  try {
    const buffer = await fs.promises.readFile(filePath);
    const blob = new Blob([buffer]);
    const metadata = await parseBlob(blob);
    const title = metadata.common.title || fallbackName;
    const artist = metadata.common.artist || '';
    return { title, artist };
  } catch {
    return { title: fallbackName, artist: '' };
  }
}

async function buildQueueFromFolderResult(result, autoplay = false) {
  if (!result || result.canceled) return;

  queue = [];
  currentIndex = 0;

  for (const file of result.files) {
    const { title, artist } = await getTrackMetadataFromPath(file.path, file.name);
    queue.push({
      name: file.name,
      path: file.path,
      url: pathToFileURL(file.path).href,
      title,
      artist
    });
  }

  if (queue.length > 0) {
    currentIndex = Math.max(0, queue.findIndex(track => track.path && track.path === result.lastTrackPath));

    if (autoplay) {
      await playTrack(currentIndex);
    } else {
      audio.src = queue[currentIndex].url;
      updateTrackMeta(queue[currentIndex]);
      await extractAlbumArt(queue[currentIndex]);
      updateQueueDisplay();
    }
    return;
  }

  updateTrackMeta();
  albumArt.style.backgroundImage = '';
  updateQueueDisplay();
}

async function openMusicFolder() {
  closeMenu();
  const result = await ipcRenderer.invoke('select-music-folder');
  await buildQueueFromFolderResult(result, true);
}

let queue = [];
let currentIndex = 0;
let isShuffling = false;
let isLooping = false;
let draggedQueueIndex = null;

function updatePlaybackModeButtons() {
  shuffleBtn.classList.toggle('is-active', isShuffling);
  loopBtn.classList.toggle('is-active', isLooping);
  audio.loop = isLooping;
}

function savePlaybackState() {
  ipcRenderer.invoke('save-playback-state', { isShuffling, isLooping });
}

async function loadPlaybackState() {
  const playbackState = await ipcRenderer.invoke('load-playback-state');
  isShuffling = Boolean(playbackState.isShuffling);
  isLooping = Boolean(playbackState.isLooping);
  updatePlaybackModeButtons();
}

function updateTrackMeta(track) {
  titleDiv.textContent = track?.title || track?.name || 'No track selected';
  artistDiv.textContent = track?.artist || (track ? 'Unknown artist' : 'Choose a folder to start listening');
  fullscreenTitleDiv.textContent = titleDiv.textContent;
  fullscreenArtistDiv.textContent = artistDiv.textContent;
}

function updateQueueDisplay(tracks = queue) {
  const trackCount = tracks.length;
  const tracksHtml = trackCount
    ? tracks.map((track, i) => {
      const actualIndex = queue.indexOf(track);
      return `<div class="queue-track${actualIndex === currentIndex ? ' active' : ''}" data-index="${actualIndex}" draggable="true">
        <span class="queue-number">${i + 1}</span>
        <span class="track-info">
          <span class="track-title">${track.title || track.name}</span>
          <span class="track-artist">${track.artist || 'Unknown artist'}</span>
        </span>
        <button class="queue-remove" title="Remove from queue" aria-label="Remove from queue" data-index="${actualIndex}">
          <i class="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
      </div>`;
    }).join('')
    : '<div class="queue-empty">Choose a folder or drop audio files here to build your queue.</div>';

  queueDiv.innerHTML = `
    <div class="queue-header">
      <span class="queue-title">Queue</span>
      <div class="queue-actions">
        <span class="queue-count">${trackCount} ${trackCount === 1 ? 'track' : 'tracks'}</span>
        <button id="clear-queue" title="Clear queue" aria-label="Clear queue"${trackCount === 0 ? ' disabled' : ''}>
          <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
        </button>
      </div>
    </div>
    ${tracksHtml}
  `;

  document.getElementById('clear-queue').onclick = clearQueue;

  Array.from(document.getElementsByClassName('queue-remove')).forEach(button => {
    button.onclick = (e) => {
      e.stopPropagation();
      removeFromQueue(Number(button.getAttribute('data-index')));
    };
    button.ondragstart = (e) => e.preventDefault();
  });

  // Add click listeners to play from queue
  Array.from(document.getElementsByClassName('queue-track')).forEach(el => {
    el.onclick = (e) => {
      const idx = Number(el.getAttribute('data-index'));
      playTrack(idx);
    };
    el.ondragstart = (e) => {
      draggedQueueIndex = Number(el.getAttribute('data-index'));
      el.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(draggedQueueIndex));
    };
    el.ondragover = (e) => {
      e.preventDefault();
      if (Number(el.getAttribute('data-index')) !== draggedQueueIndex) {
        el.classList.add('is-drop-target');
      }
    };
    el.ondragleave = () => {
      el.classList.remove('is-drop-target');
    };
    el.ondrop = (e) => {
      e.preventDefault();
      const dropIndex = Number(el.getAttribute('data-index'));
      reorderQueue(draggedQueueIndex, dropIndex);
    };
    el.ondragend = () => {
      draggedQueueIndex = null;
      clearQueueDragState();
    };
  });
}

function resetPlaybackState() {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  updateTrackMeta();
  albumArt.style.backgroundImage = '';
  fullscreenAlbumArt.style.backgroundImage = '';
  updatePlayPauseButton();
  updateProgress();
}

async function clearQueue() {
  queue = [];
  currentIndex = 0;
  draggedQueueIndex = null;
  resetPlaybackState();
  await ipcRenderer.invoke('clear-remembered-folder');
  updateQueueDisplay();
}

async function removeFromQueue(index) {
  if (index < 0 || index >= queue.length) return;

  const wasCurrentTrack = index === currentIndex;
  const wasPlaying = !audio.paused;
  queue.splice(index, 1);

  if (queue.length === 0) {
    currentIndex = 0;
    resetPlaybackState();
    ipcRenderer.invoke('save-current-track', '');
    updateQueueDisplay();
    return;
  }

  if (index < currentIndex) {
    currentIndex -= 1;
  } else if (currentIndex >= queue.length) {
    currentIndex = 0;
  }

  if (wasCurrentTrack) {
    if (wasPlaying) {
      await playTrack(currentIndex);
      return;
    }

    audio.src = queue[currentIndex].url;
    saveCurrentTrack();
    updateTrackMeta(queue[currentIndex]);
    await extractAlbumArt(queue[currentIndex]);
  }

  updateQueueDisplay();
}

function clearQueueDragState() {
  Array.from(document.getElementsByClassName('queue-track')).forEach(el => {
    el.classList.remove('is-dragging', 'is-drop-target');
  });
}

function reorderQueue(fromIndex, toIndex) {
  if (
    fromIndex === null ||
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= queue.length ||
    toIndex >= queue.length
  ) {
    clearQueueDragState();
    return;
  }

  const activeTrack = queue[currentIndex];
  const [movedTrack] = queue.splice(fromIndex, 1);
  queue.splice(toIndex, 0, movedTrack);
  currentIndex = queue.indexOf(activeTrack);
  draggedQueueIndex = null;
  updateQueueDisplay();
}

async function playTrack(index) {
  if (queue.length === 0) return;
  currentIndex = index;
  audio.src = queue[currentIndex].url;
  saveCurrentTrack();
  updateTrackMeta(queue[currentIndex]);
  await extractAlbumArt(queue[currentIndex]);
  await audio.play();
  updateQueueDisplay();
}

function saveCurrentTrack() {
  const trackPath = queue[currentIndex]?.path || '';
  ipcRenderer.invoke('save-current-track', trackPath);
}

function nextTrack() {
  if (isShuffling) {
    currentIndex = Math.floor(Math.random() * queue.length);
  } else {
    currentIndex = (currentIndex + 1) % queue.length;
  }
  playTrack(currentIndex);
}

function prevTrack() {
  currentIndex = (currentIndex - 1 + queue.length) % queue.length;
  playTrack(currentIndex);
}

function toggleShuffle() {
  isShuffling = !isShuffling;
  updatePlaybackModeButtons();
  savePlaybackState();
}

function toggleLoop() {
  isLooping = !isLooping;
  updatePlaybackModeButtons();
  savePlaybackState();
}

async function extractAlbumArt(track) {
  try {
    const blob = track.path
      ? new Blob([await fs.promises.readFile(track.path)])
      : await fetch(track.url).then(response => response.blob());
    const metadata = await parseBlob(blob);
    if (metadata.common.picture && metadata.common.picture.length > 0) {
      const pic = metadata.common.picture[0];
      const base64 = URL.createObjectURL(new Blob([pic.data], { type: pic.format }));
      albumArt.style.backgroundImage = `url('${base64}')`;
      fullscreenAlbumArt.style.backgroundImage = `url('${base64}')`;
      return;
    }
  } catch (e) {
    // Fallback to default art
  }
  albumArt.style.backgroundImage = "url('https://placehold.co/200x200/111/fff?text=No+Art')";
  fullscreenAlbumArt.style.backgroundImage = albumArt.style.backgroundImage;
}

function openFullscreenPlayer() {
  fullscreenPlayer.classList.add('is-open');
  fullscreenPlayer.setAttribute('aria-hidden', 'false');
  updateProgress();
}

function closeFullscreenPlayer() {
  fullscreenPlayer.classList.remove('is-open');
  fullscreenPlayer.setAttribute('aria-hidden', 'true');
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '0:00';

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${minutes}:${remainingSeconds}`;
}

function updateProgress() {
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  const currentTime = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;

  [progressBar, miniProgressBar].forEach(bar => {
    bar.max = duration || 100;
  });

  if (!isScrubbing) {
    progressBar.value = duration ? currentTime : 0;
    miniProgressBar.value = duration ? currentTime : 0;
  }

  currentTimeLabel.textContent = formatTime(currentTime);
  durationLabel.textContent = formatTime(duration);
  miniCurrentTimeLabel.textContent = currentTimeLabel.textContent;
  miniDurationLabel.textContent = durationLabel.textContent;
}

function scrubToProgress(progressInput) {
  if (!Number.isFinite(audio.duration)) return;
  audio.currentTime = Number(progressInput.value);
  updateProgress();
}

playPauseBtn.onclick = togglePlayPause;
fullscreenPlayPauseBtn.onclick = togglePlayPause;
nextBtn.onclick = nextTrack;
prevBtn.onclick = prevTrack;
fullscreenNextBtn.onclick = nextTrack;
fullscreenPrevBtn.onclick = prevTrack;
shuffleBtn.onclick = toggleShuffle;
loopBtn.onclick = toggleLoop;
albumArt.onclick = openFullscreenPlayer;
albumArt.onkeydown = (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    openFullscreenPlayer();
  }
};
fullscreenCloseBtn.onclick = closeFullscreenPlayer;
progressBar.oninput = () => {
  isScrubbing = true;
  currentTimeLabel.textContent = formatTime(Number(progressBar.value));
  miniCurrentTimeLabel.textContent = currentTimeLabel.textContent;
};
progressBar.onchange = () => {
  scrubToProgress(progressBar);
  isScrubbing = false;
};
miniProgressBar.oninput = () => {
  isScrubbing = true;
  miniCurrentTimeLabel.textContent = formatTime(Number(miniProgressBar.value));
  currentTimeLabel.textContent = miniCurrentTimeLabel.textContent;
};
miniProgressBar.onchange = () => {
  scrubToProgress(miniProgressBar);
  isScrubbing = false;
};
menuToggleBtn.onclick = (event) => {
  event.stopPropagation();
  toggleMenu();
};
themeToggleBtn.onclick = toggleTheme;
menuPanel.onclick = (event) => event.stopPropagation();
window.addEventListener('click', closeMenu);
audio.onplay = updatePlayPauseButton;
audio.onpause = updatePlayPauseButton;
audio.ontimeupdate = updateProgress;
audio.ondurationchange = updateProgress;
audio.onloadedmetadata = updateProgress;
audio.onended = () => {
  updatePlayPauseButton();
  updateProgress();
  if (!isLooping) nextTrack();
};

// MVP: Drag & drop files to queue
window.ondragover = window.ondrop = e => { e.preventDefault(); };
window.addEventListener('drop', e => {
  e.preventDefault();
  (async () => {
    for (const file of e.dataTransfer.files) {
      if (file.type.startsWith('audio/')) {
        const { title, artist } = await getTrackMetadata(file);
        queue.push({
          name: file.name,
          url: URL.createObjectURL(file),
          title,
          artist
        });
      }
    }
    if (queue.length === 1) playTrack(0);
    updateQueueDisplay();
  })();
});

applyTheme(localStorage.getItem('playr-theme') || document.body.dataset.theme || 'light');
loadSavedTheme();
updateTrackMeta();
updatePlayPauseButton();
updateProgress();
loadPlaybackState();
updateQueueDisplay();
ipcRenderer.invoke('load-last-music-folder').then(result => buildQueueFromFolderResult(result));

// --- Keyboard Shortcuts ---
document.addEventListener('keydown', (event) => {
  // Space or MediaPlayPause: Play/Pause
  if ((event.code === 'Space' || event.code === 'MediaPlayPause') && !event.target.matches('input, textarea')) {
    event.preventDefault();
    togglePlayPause();
  }
  // Next track
  if ((event.ctrlKey && event.key === 'ArrowRight') || event.code === 'MediaTrackNext') {
    event.preventDefault();
    nextTrack();
  }
  // Previous track
  if ((event.ctrlKey && event.key === 'ArrowLeft') || event.code === 'MediaTrackPrevious') {
    event.preventDefault();
    prevTrack();
  }
  // Shuffle
  if (event.ctrlKey && event.key.toLowerCase() === 's') {
    event.preventDefault();
    toggleShuffle();
  }
  // Loop
  if (event.ctrlKey && event.key.toLowerCase() === 'l') {
    event.preventDefault();
    toggleLoop();
  }
  // Focus search bar
  if (event.ctrlKey && event.key.toLowerCase() === 'f') {
    event.preventDefault();
    document.getElementById('search-bar').focus();
  }
});

// --- Search Bar Logic ---
const searchBar = document.getElementById('search-bar');
let filteredQueue = [];
searchBar.addEventListener('input', (e) => {
  const query = e.target.value.toLowerCase();
  if (!query) {
    updateQueueDisplay();
    return;
  }
  // Filter queue display by title or artist
  filteredQueue = queue.filter(track =>
    (track.title && track.title.toLowerCase().includes(query)) ||
    (track.artist && track.artist.toLowerCase().includes(query)) ||
    (track.name && track.name.toLowerCase().includes(query))
  );
  updateQueueDisplay(filteredQueue);
});

// --- Media Session API for OS Mini Player ---
if ('mediaSession' in navigator) {
  navigator.mediaSession.metadata = new window.MediaMetadata({
    title: 'Playr',
    artist: '',
    album: '',
    artwork: []
  });
  
  const updateMediaSession = (track) => {
    if (!track) return;
    navigator.mediaSession.metadata.title = track.title || track.name || 'Playr';
    navigator.mediaSession.metadata.artist = track.artist || '';
    if (track.artwork) {
      navigator.mediaSession.metadata.artwork = [{ src: track.artwork, sizes: '512x512', type: 'image/png' }];
    }
  };
  
  navigator.mediaSession.setActionHandler('play', () => togglePlayPause());
  navigator.mediaSession.setActionHandler('pause', () => togglePlayPause());
  navigator.mediaSession.setActionHandler('previoustrack', () => prevTrack());
  navigator.mediaSession.setActionHandler('nexttrack', () => nextTrack());
}

// --- Taskbar Mini Player Support for Windows ---
ipcRenderer.on('taskbar-play-pause', () => togglePlayPause());
ipcRenderer.on('taskbar-next', () => nextTrack());
ipcRenderer.on('taskbar-prev', () => prevTrack());

// Setup taskbar buttons when app starts
ipcRenderer.invoke('setup-taskbar-buttons').catch(console.error);
