let player;
let playlist = JSON.parse(localStorage.getItem('vibestream_playlist')) || [];
let currentIndex = 0;
let isPlayerReady = false;
let isRepeat = false;
let progressInterval;
let currentBlobUrl = null;

// IndexedDB Init
let db;
const initDB = () => {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open('MuzikCalarDB', 1);
        req.onupgradeneeded = e => {
            db = e.target.result;
            if (!db.objectStoreNames.contains('tracks')) {
                db.createObjectStore('tracks');
            }
        };
        req.onsuccess = e => { db = e.target.result; resolve(); };
        req.onerror = e => reject(e);
    });
};

const saveBlob = (id, blob) => {
    return new Promise((resolve, reject) => {
        const tx = db.transaction('tracks', 'readwrite');
        tx.objectStore('tracks').put(blob, id);
        tx.oncomplete = resolve;
        tx.onerror = reject;
    });
};

const getBlob = (id) => {
    return new Promise((resolve, reject) => {
        const tx = db.transaction('tracks', 'readonly');
        const req = tx.objectStore('tracks').get(id);
        req.onsuccess = () => resolve(req.result);
        req.onerror = reject;
    });
};

const deleteBlob = (id) => {
    return new Promise((resolve, reject) => {
        const tx = db.transaction('tracks', 'readwrite');
        tx.objectStore('tracks').delete(id);
        tx.oncomplete = resolve;
        tx.onerror = reject;
    });
};

initDB().then(() => console.log("IndexedDB Hazır")).catch(console.error);

// UI DOM Elements
const ytForm = document.getElementById('add-song-form');
const ytInput = document.getElementById('yt-url');
const localForm = document.getElementById('local-upload-form');
const localInput = document.getElementById('local-file-input');
const uploadStatus = document.getElementById('upload-status');

const tabYt = document.getElementById('tab-yt');
const tabLocal = document.getElementById('tab-local');

const playlistEl = document.getElementById('playlist');
const songCountEl = document.getElementById('song-count');
const currentTitleEl = document.getElementById('current-title');

const ytWrapper = document.getElementById('yt-wrapper');
const localWrapper = document.getElementById('local-wrapper');
const localPlayerEl = document.getElementById('local-player');

const playPauseBtn = document.getElementById('play-pause-btn');
const prevBtn = document.getElementById('prev-btn');
const nextBtn = document.getElementById('next-btn');
const repeatBtn = document.getElementById('repeat-btn');

const currentTxt = document.getElementById('current-time');
const totalTxt = document.getElementById('total-time');
const progressBg = document.getElementById('progress-bg');
const progressFill = document.getElementById('progress-fill');

// Tab Logic
tabYt.addEventListener('click', () => {
    tabYt.classList.add('active');
    tabLocal.classList.remove('active');
    ytForm.classList.add('active-form');
    ytForm.classList.remove('hidden-form');
    localForm.classList.add('hidden-form');
    localForm.classList.remove('active-form');
});

tabLocal.addEventListener('click', () => {
    tabLocal.classList.add('active');
    tabYt.classList.remove('active');
    localForm.classList.add('active-form');
    localForm.classList.remove('hidden-form');
    ytForm.classList.add('hidden-form');
    ytForm.classList.remove('active-form');
});

function formatTime(seconds) {
    if (isNaN(seconds) || seconds < 0) return "0:00";
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s < 10 ? '0' + s : s}`;
}

function extractVideoID(url) {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
}

function savePlaylist() {
    localStorage.setItem('vibestream_playlist', JSON.stringify(playlist));
    renderPlaylist();
}

// Player Init
function onYouTubeIframeAPIReady() {
    player = new YT.Player('yt-player', {
        height: '100%',
        width: '100%',
        playerVars: {
            'autoplay': 0,
            'controls': 1,
            'rel': 0,
            'showinfo': 0,
            'modestbranding': 1,
            'enablejsapi': 1,
            'disablekb': 1
        },
        events: {
            'onReady': onPlayerReady,
            'onStateChange': onPlayerStateChange,
            'onError': onPlayerError
        }
    });
}

function onPlayerReady(event) {
    isPlayerReady = true;
    renderPlaylist();
    if (playlist.length > 0) {
        loadSong(0, false);
    }
}

function onPlayerStateChange(event) {
    const icon = playPauseBtn.querySelector('i');

    if (event.data === YT.PlayerState.PLAYING) {
        icon.className = 'fa-solid fa-pause';
        startProgressInterval();
    } else if (event.data === YT.PlayerState.PAUSED || event.data === YT.PlayerState.UNSTARTED) {
        icon.className = 'fa-solid fa-play';
        stopProgressInterval();
    } else if (event.data === YT.PlayerState.ENDED) {
        icon.className = 'fa-solid fa-play';
        stopProgressInterval();
        if (isRepeat) {
            player.playVideo();
        } else {
            playNext();
        }
    }
}

function onPlayerError(event) {
    alert("Bu video oynatılamıyor. Otomatik olarak atlanıyor.");
    setTimeout(playNext, 1500);
}

// Fetch Title
async function fetchVideoTitle(videoId) {
    try {
        const response = await fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${videoId}`);
        const data = await response.json();
        return data.title || `YouTube Şarkısı (${videoId})`;
    } catch (e) {
        return `Şarkı (${videoId})`;
    }
}

// Add YouTube Link
ytForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = ytInput.value.trim();
    const btn = ytForm.querySelector('button');
    const oldHtml = btn.innerHTML;

    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    btn.disabled = true;

    const videoId = extractVideoID(url);
    if (!videoId) {
        alert("Geçerli bir YouTube linki gerekli.");
        btn.innerHTML = oldHtml;
        btn.disabled = false;
        return;
    }

    if (playlist.some(s => s.id === videoId && s.type === 'youtube')) {
        alert("Bu şarkı zaten listede!");
    } else {
        const title = await fetchVideoTitle(videoId);
        playlist.push({ id: videoId, title, type: 'youtube' });
        savePlaylist();
        ytInput.value = '';

        if (playlist.length === 1 && isPlayerReady) {
            loadSong(0, false);
        }
    }

    btn.innerHTML = oldHtml;
    btn.disabled = false;
});

// Add Local File
localForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = localInput.files[0];
    if (!file) return;

    if (!db) {
        alert("Tarayıcınızın depolama altyapısı yüklenemedi.");
        return;
    }

    const btn = localForm.querySelector('button');
    const oldHtml = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    btn.disabled = true;
    uploadStatus.style.display = 'block';
    uploadStatus.style.color = "var(--text-secondary)";
    uploadStatus.textContent = "Kaydediliyor...";

    try {
        const blobId = 'local_' + Date.now();
        await saveBlob(blobId, file);
        playlist.push({
            id: blobId,
            title: file.name.replace('.mp3', ''),
            type: 'indexeddb'
        });
        savePlaylist();
        localInput.value = '';
        uploadStatus.style.color = "var(--accent)";
        uploadStatus.textContent = "Kaydedildi!";
        setTimeout(() => { uploadStatus.style.display = 'none'; }, 2000);

        if (playlist.length === 1) {
            loadSong(0, false);
        }
    } catch (err) {
        uploadStatus.style.color = "red";
        uploadStatus.textContent = "Hata oluştu.";
    } finally {
        btn.innerHTML = oldHtml;
        btn.disabled = false;
    }
});

// Load Song
async function loadSong(index, autoPlay = true) {
    if (index < 0 || index >= playlist.length) return;

    stopProgressInterval();
    currentIndex = index;
    const song = playlist[currentIndex];

    currentTitleEl.textContent = song.title;

    if (song.type === 'youtube') {
        localPlayerEl.pause();
        ytWrapper.classList.add('active');
        localWrapper.classList.remove('active');

        if (isPlayerReady) {
            if (autoPlay) {
                player.loadVideoById({ videoId: song.id });
            } else {
                player.cueVideoById({ videoId: song.id });
                updateProgressUI(0, 0);
            }
        }
    } else if (song.type === 'indexeddb') {
        if (isPlayerReady) player.stopVideo();
        localWrapper.classList.add('active');
        ytWrapper.classList.remove('active');

        try {
            const blob = await getBlob(song.id);
            if (!blob) {
                alert("Bu ses dosyası kayıp.");
                return;
            }
            if (currentBlobUrl) URL.revokeObjectURL(currentBlobUrl);
            currentBlobUrl = URL.createObjectURL(blob);
            localPlayerEl.src = currentBlobUrl;

            localPlayerEl.onloadedmetadata = () => {
                updateProgressUI(0, localPlayerEl.duration || 0);
            };

            if (autoPlay) {
                localPlayerEl.play().catch(e => console.error(e));
                playPauseBtn.querySelector('i').className = 'fa-solid fa-pause';
            } else {
                playPauseBtn.querySelector('i').className = 'fa-solid fa-play';
            }
        } catch (e) {
            console.error(e);
        }
    }

    updatePlaylistHighlight();
}

// Local Player Events
localPlayerEl.addEventListener('play', () => {
    playPauseBtn.querySelector('i').className = 'fa-solid fa-pause';
    startProgressInterval();
});
localPlayerEl.addEventListener('pause', () => {
    playPauseBtn.querySelector('i').className = 'fa-solid fa-play';
    stopProgressInterval();
});
localPlayerEl.addEventListener('ended', () => {
    stopProgressInterval();
    if (isRepeat) {
        localPlayerEl.currentTime = 0;
        localPlayerEl.play();
    } else {
        playNext();
    }
});

function startProgressInterval() {
    stopProgressInterval();
    progressInterval = setInterval(updateProgress, 500);
}
function stopProgressInterval() {
    if (progressInterval) clearInterval(progressInterval);
}

function updateProgress() {
    if (playlist.length === 0) return;
    const song = playlist[currentIndex];
    let current = 0;
    let total = 0;

    if (song.type === 'youtube' && isPlayerReady && player && player.getPlayerState() === YT.PlayerState.PLAYING) {
        current = player.getCurrentTime() || 0;
        total = player.getDuration() || 0;
    } else if (song.type === 'indexeddb') {
        current = localPlayerEl.currentTime || 0;
        total = localPlayerEl.duration || 0;
    }

    updateProgressUI(current, total);
}

function updateProgressUI(current, total) {
    currentTxt.textContent = formatTime(current);
    totalTxt.textContent = formatTime(total);
    if (total > 0) {
        progressFill.style.width = `${(current / total) * 100}%`;
    } else {
        progressFill.style.width = `0%`;
    }
}

// Seek
progressBg.addEventListener('click', (e) => {
    if (playlist.length === 0) return;
    const rect = progressBg.getBoundingClientRect();
    const perc = (e.clientX - rect.left) / rect.width;
    const song = playlist[currentIndex];

    if (song.type === 'youtube' && isPlayerReady) {
        const d = player.getDuration();
        if (d > 0) {
            player.seekTo(d * perc, true);
        }
    } else if (song.type === 'indexeddb') {
        const d = localPlayerEl.duration;
        if (d > 0) {
            localPlayerEl.currentTime = d * perc;
        }
    }
});

// Controls
playPauseBtn.addEventListener('click', () => {
    if (playlist.length === 0) return;
    const song = playlist[currentIndex];

    if (song.type === 'youtube') {
        if (!isPlayerReady) return;
        const state = player.getPlayerState();
        if (state === YT.PlayerState.PLAYING) {
            player.pauseVideo();
        } else {
            player.playVideo();
        }
    } else if (song.type === 'indexeddb') {
        if (localPlayerEl.paused) {
            localPlayerEl.play();
        } else {
            localPlayerEl.pause();
        }
    }
});

prevBtn.addEventListener('click', () => {
    if (playlist.length === 0) return;
    let index = currentIndex === 0 ? playlist.length - 1 : currentIndex - 1;
    loadSong(index, true);
});

nextBtn.addEventListener('click', playNext);
function playNext() {
    if (playlist.length === 0) return;
    let index = currentIndex === playlist.length - 1 ? 0 : currentIndex + 1;
    loadSong(index, true);
}

repeatBtn.addEventListener('click', () => {
    isRepeat = !isRepeat;
    if (isRepeat) repeatBtn.classList.add('active');
    else repeatBtn.classList.remove('active');
});

function renderPlaylist() {
    songCountEl.textContent = `${playlist.length} Şarkı`;
    playlistEl.innerHTML = '';

    if (playlist.length === 0) {
        playlistEl.innerHTML = `<li class="empty-state">Bağlantı veya MP3 ekleyin</li>`;
        currentTitleEl.textContent = 'Şu An Çalmıyor';
        updateProgressUI(0, 0);
        ytWrapper.classList.add('active');
        localWrapper.classList.remove('active');
        return;
    }

    playlist.forEach((song, index) => {
        const li = document.createElement('li');
        li.className = `playlist-item ${index === currentIndex ? 'active' : ''}`;

        let icon = song.type === 'youtube' ? 'fa-brands fa-youtube' : 'fa-solid fa-file-audio';

        li.innerHTML = `
            <div class="song-info" onclick="window.playSpecific(${index})">
                <i class="${icon} song-icon"></i>
                <span class="song-title" title="${song.title}">${song.title}</span>
            </div>
            <button class="delete-btn" onclick="window.removeSong(${index})"><i class="fa-solid fa-xmark"></i></button>
        `;
        playlistEl.appendChild(li);
    });
}

function updatePlaylistHighlight() {
    const items = playlistEl.querySelectorAll('.playlist-item');
    items.forEach((item, idx) => {
        if (idx === currentIndex) item.classList.add('active');
        else item.classList.remove('active');
    });
}

window.playSpecific = (index) => {
    loadSong(index, true);
};

window.removeSong = async (index) => {
    event.stopPropagation();
    const song = playlist[index];

    if (song.type === 'indexeddb') {
        try { await deleteBlob(song.id); } catch (e) { }
    }

    playlist.splice(index, 1);
    savePlaylist();

    if (playlist.length === 0) {
        if (isPlayerReady) player.stopVideo();
        localPlayerEl.pause();
        localPlayerEl.src = '';
        renderPlaylist();
        playPauseBtn.querySelector('i').className = 'fa-solid fa-play';
    } else {
        if (index === currentIndex) {
            loadSong(index >= playlist.length ? 0 : index, false);
        } else if (index < currentIndex) {
            currentIndex--;
            updatePlaylistHighlight();
        }
    }
};

if (!isPlayerReady) renderPlaylist();
