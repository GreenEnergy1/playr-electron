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
let activeLibraryView = 'queue';
let searchQuery = '';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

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
    if (!audio.src && playbackTracks.length > 0) {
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
    const album = metadata.common.album || '';
    return { title, artist, album };
  } catch {
    return { title: file.name, artist: '', album: '' };
  }
}

async function getTrackMetadataFromPath(filePath, fallbackName) {
  try {
    const buffer = await fs.promises.readFile(filePath);
    const blob = new Blob([buffer]);
    const metadata = await parseBlob(blob);
    const title = metadata.common.title || fallbackName;
    const artist = metadata.common.artist || '';
    const album = metadata.common.album || '';
    return { title, artist, album };
  } catch {
    return { title: fallbackName, artist: '', album: '' };
  }
}

async function buildQueueFromFolderResult(result, autoplay = false) {
  if (!result || result.canceled) return;

  libraryTracks = [];
  queue = [];
  playbackTracks = queue;
  currentIndex = 0;

  for (const file of result.files) {
    const { title, artist, album } = await getTrackMetadataFromPath(file.path, file.name);
    libraryTracks.push({
      name: file.name,
      path: file.path,
      url: pathToFileURL(file.path).href,
      title,
      artist,
      album
    });
  }

  queue = [...libraryTracks];
  playbackTracks = queue;

  if (queue.length > 0) {
    currentIndex = Math.max(0, queue.findIndex(track => track.path && track.path === result.lastTrackPath));

    if (autoplay) {
      await playTrack(currentIndex);
    } else {
      audio.src = queue[currentIndex].url;
      updateTrackMeta(queue[currentIndex]);
      await extractAlbumArt(queue[currentIndex]);
      updateLibraryDisplay();
    }
    return;
  }

  updateTrackMeta();
  albumArt.style.backgroundImage = '';
  updateLibraryDisplay();
}

async function openMusicFolder() {
  closeMenu();
  const result = await ipcRenderer.invoke('select-music-folder');
  await buildQueueFromFolderResult(result, true);
}

let queue = [];
let libraryTracks = [];
let playbackTracks = queue;
let currentIndex = 0;
let isShuffling = false;
let loopMode = 'off';
let draggedQueueIndex = null;

function getCurrentTrack() {
  return playbackTracks[currentIndex] || null;
}

function updatePlaybackModeButtons() {
  shuffleBtn.classList.toggle('is-active', isShuffling);
  loopBtn.classList.toggle('is-active', loopMode !== 'off');
  audio.loop = loopMode === 'one';

  const modeLabels = {
    off: 'Loop off',
    one: 'Loop one',
    all: 'Loop all'
  };
  const modeBadges = {
    off: '',
    one: '<span class="loop-mode-indicator">1</span>',
    all: '<span class="loop-mode-indicator">A</span>'
  };

  loopBtn.title = modeLabels[loopMode];
  loopBtn.setAttribute('aria-label', modeLabels[loopMode]);
  loopBtn.innerHTML = `<i class="fa-solid fa-repeat" aria-hidden="true"></i>${modeBadges[loopMode]}`;
}

function savePlaybackState() {
  ipcRenderer.invoke('save-playback-state', { isShuffling, loopMode });
}

async function loadPlaybackState() {
  const playbackState = await ipcRenderer.invoke('load-playback-state');
  isShuffling = Boolean(playbackState.isShuffling);
  loopMode = ['off', 'one', 'all'].includes(playbackState.loopMode)
    ? playbackState.loopMode
    : (playbackState.isLooping ? 'one' : 'off');
  updatePlaybackModeButtons();
}

function updateTrackMeta(track) {
  titleDiv.textContent = track?.title || track?.name || 'No track selected';
  artistDiv.textContent = track?.artist || (track ? 'Unknown artist' : 'Choose a folder to start listening');
  fullscreenTitleDiv.textContent = titleDiv.textContent;
  fullscreenArtistDiv.textContent = artistDiv.textContent;
}

function getFilteredTracks() {
  if (!searchQuery) return libraryTracks;

  return libraryTracks.filter(track =>
    (track.title && track.title.toLowerCase().includes(searchQuery)) ||
    (track.artist && track.artist.toLowerCase().includes(searchQuery)) ||
    (track.album && track.album.toLowerCase().includes(searchQuery)) ||
    (track.name && track.name.toLowerCase().includes(searchQuery))
  );
}

function groupTracks(tracks, key, fallback) {
  const groups = new Map();

  tracks.forEach(track => {
    const label = (track[key] || fallback).trim() || fallback;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(track);
  });

  return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
}

function getLibraryTabsHtml() {
  const tabs = [
    ['queue', 'Queue'],
    ['tracks', 'Tracks'],
    ['artists', 'Artists'],
    ['albums', 'Albums']
  ];

  return `<div class="library-tabs" role="tablist" aria-label="Library views">
    ${tabs.map(([view, label]) => `
      <button class="library-tab${activeLibraryView === view ? ' is-active' : ''}" role="tab" aria-selected="${activeLibraryView === view}" data-view="${view}">
        ${label}
      </button>
    `).join('')}
  </div>`;
}

function bindLibraryTabs() {
  Array.from(document.getElementsByClassName('library-tab')).forEach(button => {
    button.onclick = () => {
      activeLibraryView = button.getAttribute('data-view');
      updateLibraryDisplay();
    };
  });
}

function updateQueueDisplay(tracks = getFilteredTracks()) {
  tracks = queue.filter(track => !searchQuery || (
    (track.title && track.title.toLowerCase().includes(searchQuery)) ||
    (track.artist && track.artist.toLowerCase().includes(searchQuery)) ||
    (track.album && track.album.toLowerCase().includes(searchQuery)) ||
    (track.name && track.name.toLowerCase().includes(searchQuery))
  ));
  const trackCount = tracks.length;
  const currentTrack = getCurrentTrack();
  const tracksHtml = trackCount
    ? tracks.map((track, i) => {
      const actualIndex = queue.indexOf(track);
      return `<div class="queue-track${track === currentTrack ? ' active' : ''}" data-index="${actualIndex}" draggable="true">
        <span class="queue-number">${i + 1}</span>
        <span class="track-info">
          <span class="track-title">${escapeHtml(track.title || track.name)}</span>
          <span class="track-artist">${escapeHtml(track.artist || 'Unknown artist')}</span>
        </span>
        <button class="queue-remove" title="Remove from queue" aria-label="Remove from queue" data-index="${actualIndex}">
          <i class="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
      </div>`;
    }).join('')
    : '<div class="queue-empty">Choose a folder or drop audio files here to build your queue.</div>';

  queueDiv.innerHTML = `
    ${getLibraryTabsHtml()}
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

  bindLibraryTabs();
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
      playTrack(idx, queue);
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

function updateTracksDisplay() {
  const tracks = getFilteredTracks();
  const currentTrack = getCurrentTrack();
  const tracksHtml = tracks.length
    ? tracks.map((track, i) => {
      return `<button class="library-track${track === currentTrack ? ' active' : ''}" data-index="${i}">
        <span class="track-title">${escapeHtml(track.title || track.name)}</span>
        <span class="track-artist">${escapeHtml(track.artist || 'Unknown artist')}${track.album ? ` - ${escapeHtml(track.album)}` : ''}</span>
      </button>`;
    }).join('')
    : '<div class="queue-empty">No tracks found.</div>';

  queueDiv.innerHTML = `
    ${getLibraryTabsHtml()}
    <div class="queue-header">
      <span class="queue-title">Tracks</span>
      <span class="queue-count">${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'}</span>
    </div>
    <div class="library-track-list">
      ${tracksHtml}
    </div>
  `;

  bindLibraryTabs();
  Array.from(document.getElementsByClassName('library-track')).forEach(button => {
    button.onclick = () => playAsQueue(Number(button.getAttribute('data-index')), tracks);
  });
}

function updateGroupedLibraryDisplay(view) {
  const tracks = getFilteredTracks();
  const key = view === 'artists' ? 'artist' : 'album';
  const fallback = view === 'artists' ? 'Unknown artist' : 'Unknown album';
  const title = view === 'artists' ? 'Artists' : 'Albums';
  const groups = groupTracks(tracks, key, fallback);
  const currentTrack = getCurrentTrack();
  const groupsHtml = groups.length
    ? groups.map(([label, groupTracks]) => `
      <section class="library-group">
        <button class="library-group-header" data-index="0" data-track-list="${escapeHtml(label)}">
          <span>
            <span class="library-group-title">${escapeHtml(label)}</span>
            <span class="library-group-count">${groupTracks.length} ${groupTracks.length === 1 ? 'track' : 'tracks'}</span>
          </span>
          <i class="fa-solid fa-play" aria-hidden="true"></i>
        </button>
        <div class="library-group-tracks">
          ${groupTracks.map(track => {
            const groupIndex = groupTracks.indexOf(track);
            return `<button class="library-track${track === currentTrack ? ' active' : ''}" data-index="${groupIndex}" data-track-list="${escapeHtml(label)}">
              <span class="track-title">${escapeHtml(track.title || track.name)}</span>
              <span class="track-artist">${escapeHtml(view === 'artists' ? (track.album || 'Unknown album') : (track.artist || 'Unknown artist'))}</span>
            </button>`;
          }).join('')}
        </div>
      </section>
    `).join('')
    : `<div class="queue-empty">No ${title.toLowerCase()} found.</div>`;

  queueDiv.innerHTML = `
    ${getLibraryTabsHtml()}
    <div class="queue-header">
      <span class="queue-title">${title}</span>
      <span class="queue-count">${groups.length} ${groups.length === 1 ? title.slice(0, -1).toLowerCase() : title.toLowerCase()}</span>
    </div>
    ${groupsHtml}
  `;

  bindLibraryTabs();
  Array.from(document.getElementsByClassName('library-group-header')).forEach(button => {
    button.onclick = () => {
      const scopedTracks = getScopedTracks(view, button.getAttribute('data-track-list'));
      playAsQueue(Number(button.getAttribute('data-index')), scopedTracks);
    };
  });
  Array.from(document.getElementsByClassName('library-track')).forEach(button => {
    button.onclick = () => {
      const scopedTracks = getScopedTracks(view, button.getAttribute('data-track-list'));
      playAsQueue(Number(button.getAttribute('data-index')), scopedTracks);
    };
  });
}

function getScopedTracks(view, label) {
  const key = view === 'artists' ? 'artist' : 'album';
  const fallback = view === 'artists' ? 'Unknown artist' : 'Unknown album';
  return getFilteredTracks().filter(track => ((track[key] || fallback).trim() || fallback) === label);
}

function updateLibraryDisplay() {
  if (activeLibraryView === 'queue') {
    updateQueueDisplay();
    return;
  }

  if (activeLibraryView === 'tracks') {
    updateTracksDisplay();
    return;
  }

  updateGroupedLibraryDisplay(activeLibraryView);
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
  const wasQueuePlayback = playbackTracks === queue;
  queue = [];
  draggedQueueIndex = null;
  if (wasQueuePlayback) {
    playbackTracks = [];
    currentIndex = 0;
    resetPlaybackState();
    ipcRenderer.invoke('save-current-track', '');
  }
  updateLibraryDisplay();
}

async function removeFromQueue(index) {
  if (index < 0 || index >= queue.length) return;

  const wasCurrentTrack = playbackTracks === queue && index === currentIndex;
  const wasPlaying = !audio.paused;
  queue.splice(index, 1);

  if (queue.length === 0) {
    if (playbackTracks === queue) {
      playbackTracks = [];
      currentIndex = 0;
      resetPlaybackState();
      ipcRenderer.invoke('save-current-track', '');
    }
    updateLibraryDisplay();
    return;
  }

  if (playbackTracks === queue) {
    if (index < currentIndex) {
      currentIndex -= 1;
    } else if (currentIndex >= queue.length) {
      currentIndex = 0;
    }
  }

  if (playbackTracks === queue && wasCurrentTrack) {
    if (wasPlaying) {
      await playTrack(currentIndex);
      return;
    }

    audio.src = queue[currentIndex].url;
    saveCurrentTrack();
    updateTrackMeta(queue[currentIndex]);
    await extractAlbumArt(queue[currentIndex]);
  }

  updateLibraryDisplay();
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

  const activeTrack = getCurrentTrack();
  const [movedTrack] = queue.splice(fromIndex, 1);
  queue.splice(toIndex, 0, movedTrack);
  if (playbackTracks === queue) {
    currentIndex = queue.indexOf(activeTrack);
  }
  draggedQueueIndex = null;
  updateLibraryDisplay();
}

async function playTrack(index, tracks = playbackTracks) {
  if (!tracks || tracks.length === 0 || index < 0 || index >= tracks.length) return;
  playbackTracks = tracks;
  currentIndex = index;
  const track = getCurrentTrack();
  audio.src = track.url;
  saveCurrentTrack();
  updateTrackMeta(track);
  await extractAlbumArt(track);
  await audio.play();
  updateLibraryDisplay();
}

async function playAsQueue(index, tracks) {
  if (!tracks || tracks.length === 0 || index < 0 || index >= tracks.length) return;
  queue = [...tracks];
  playbackTracks = queue;
  await playTrack(index, queue);
}

function saveCurrentTrack() {
  const trackPath = getCurrentTrack()?.path || '';
  ipcRenderer.invoke('save-current-track', trackPath);
}

function nextTrack() {
  if (playbackTracks.length === 0) return;

  if (isShuffling) {
    if (playbackTracks.length === 1) {
      currentIndex = 0;
    } else {
      let nextIndex = currentIndex;
      while (nextIndex === currentIndex) {
        nextIndex = Math.floor(Math.random() * playbackTracks.length);
      }
      currentIndex = nextIndex;
    }
  } else {
    currentIndex = (currentIndex + 1) % playbackTracks.length;
  }
  playTrack(currentIndex, playbackTracks);
}

function prevTrack() {
  if (playbackTracks.length === 0) return;
  currentIndex = (currentIndex - 1 + playbackTracks.length) % playbackTracks.length;
  playTrack(currentIndex, playbackTracks);
}

function toggleShuffle() {
  isShuffling = !isShuffling;
  updatePlaybackModeButtons();
  savePlaybackState();
}

function toggleLoop() {
  const modes = ['off', 'one', 'all'];
  loopMode = modes[(modes.indexOf(loopMode) + 1) % modes.length];
  updatePlaybackModeButtons();
  savePlaybackState();
}

function playNextAfterTrackEnd() {
  if (playbackTracks.length === 0 || loopMode === 'one') return;

  if (isShuffling) {
    nextTrack();
    return;
  }

  const hasNextTrack = currentIndex < playbackTracks.length - 1;
  if (hasNextTrack || loopMode === 'all') {
    nextTrack();
  }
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
  playNextAfterTrackEnd();
};

// MVP: Drag & drop files to queue
window.ondragover = window.ondrop = e => { e.preventDefault(); };
window.addEventListener('drop', e => {
  e.preventDefault();
  (async () => {
    for (const file of e.dataTransfer.files) {
      if (file.type.startsWith('audio/')) {
        const { title, artist, album } = await getTrackMetadata(file);
        const track = {
          name: file.name,
          url: URL.createObjectURL(file),
          title,
          artist,
          album
        };
        libraryTracks.push(track);
        queue.push(track);
      }
    }
    if (queue.length === 1) playTrack(0, queue);
    updateLibraryDisplay();
  })();
});

applyTheme(localStorage.getItem('playr-theme') || document.body.dataset.theme || 'light');
loadSavedTheme();
updateTrackMeta();
updatePlayPauseButton();
updateProgress();
loadPlaybackState();
updateLibraryDisplay();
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
searchBar.addEventListener('input', (e) => {
  searchQuery = e.target.value.trim().toLowerCase();
  updateLibraryDisplay();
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
