let player;
let playlist = JSON.parse(localStorage.getItem('vibestream_playlist_v2')) || [];
let currentIndex = 0;
let isPlayerReady = false;
let isRepeat = false;
let progressInterval;

// UI DOM Elements
const ytForm = document.getElementById('add-yt-form');
const ytInput = document.getElementById('yt-url');
const jukeForm = document.getElementById('add-juke-form');
const jukeInput = document.getElementById('juke-url');

const tabYt = document.getElementById('tab-yt');
const tabJuke = document.getElementById('tab-juke');

const playlistEl = document.getElementById('playlist');
const songCountEl = document.getElementById('song-count');
const currentTitleEl = document.getElementById('current-title');

const localPlayerEl = document.getElementById('local-player');
const cdCircle = document.querySelector('.cd-circle');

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
    tabJuke.classList.remove('active');
    ytForm.classList.add('active-form');
    ytForm.classList.remove('hidden-form');
    jukeForm.classList.add('hidden-form');
    jukeForm.classList.remove('active-form');
});

tabJuke.addEventListener('click', () => {
    tabJuke.classList.add('active');
    tabYt.classList.remove('active');
    jukeForm.classList.add('active-form');
    jukeForm.classList.remove('hidden-form');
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
    localStorage.setItem('vibestream_playlist_v2', JSON.stringify(playlist));
    renderPlaylist();
}

// YT API
function onYouTubeIframeAPIReady() {
    player = new YT.Player('yt-player', {
        height: '200',
        width: '200',
        playerVars: {
            'autoplay': 0,
            'controls': 0,
            'rel': 0,
            'showinfo': 0,
            'modestbranding': 1,
            'enablejsapi': 1,
            'disablekb': 1,
            'origin': window.location.origin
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
        // Just cue, prevent autoplay strict policy errors on load
        loadSong(0, false);
    }
}

function onPlayerStateChange(event) {
    const icon = playPauseBtn.querySelector('i');

    if (event.data === YT.PlayerState.PLAYING) {
        icon.className = 'fa-solid fa-pause';
        cdCircle.classList.add('spinning');
        startProgressInterval();
    } else if (event.data === YT.PlayerState.PAUSED || event.data === YT.PlayerState.UNSTARTED) {
        icon.className = 'fa-solid fa-play';
        cdCircle.classList.remove('spinning');
        stopProgressInterval();
    } else if (event.data === YT.PlayerState.ENDED) {
        icon.className = 'fa-solid fa-play';
        cdCircle.classList.remove('spinning');
        stopProgressInterval();
        if (isRepeat) {
            player.playVideo();
        } else {
            playNext();
        }
    }
}

function onPlayerError(event) {
    console.error("YT Player Error", event.data);
    let msg = "Bu video oynatılamıyor.";
    if (event.data == 150 || event.data == 101) {
        msg += " Video sahibi yerleşik oynatmaya (embed) izin vermiyor.";
    }
    alert(msg + " Sonraki şarkıya geçiliyor.");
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

// Handle Add YouTube Link
ytForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = ytInput.value.trim();
    const btn = ytForm.querySelector('button');
    const oldHtml = btn.innerHTML;

    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    btn.disabled = true;

    const videoId = extractVideoID(url);
    if (!videoId) {
        alert("Geçerli bir YouTube linki girmelisiniz.");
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

// Handle Add JukeHost MP3 Link
jukeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const url = jukeInput.value.trim();
    const titleInput = document.getElementById('juke-title');
    const customTitle = titleInput ? titleInput.value.trim() : "";

    if (playlist.some(s => s.url === url && s.type === 'juke')) {
        alert("Bu link zaten listende var!");
        return;
    }

    // Attempt to extract title from the jukehost link or generate one
    let title = "JukeHost MP3";
    try {
        const parts = url.split('/');
        const last = parts[parts.length - 1];
        if (last.length > 3) title = decodeURIComponent(last).split('?')[0];
    } catch (err) { }

    // Override with custom title if provided
    if (customTitle !== "") {
        title = customTitle;
    }

    playlist.push({
        id: 'juke_' + Date.now(),
        title: title,
        type: 'juke',
        url: url
    });

    savePlaylist();
    jukeInput.value = '';
    if (titleInput) titleInput.value = '';

    if (playlist.length === 1 && isPlayerReady) {
        loadSong(0, false);
    }
});

// Load Song Core
function loadSong(index, autoPlay = true) {
    if (index < 0 || index >= playlist.length) return;

    stopProgressInterval();
    currentIndex = index;
    const song = playlist[currentIndex];

    currentTitleEl.textContent = song.title;
    currentTitleEl.title = song.title;

    if (song.type === 'youtube') {
        localPlayerEl.pause(); // Pause HTML5 audio

        if (isPlayerReady) {
            if (autoPlay) {
                player.loadVideoById({ videoId: song.id });
            } else {
                player.cueVideoById({ videoId: song.id });
                updateProgressUI(0, 0);
            }
        }
    } else if (song.type === 'juke') {
        if (isPlayerReady) player.stopVideo(); // Stop YT

        localPlayerEl.src = song.url;
        localPlayerEl.onloadedmetadata = () => {
            updateProgressUI(0, localPlayerEl.duration || 0);
        };

        if (autoPlay) {
            localPlayerEl.play().catch(e => {
                console.error("MP3 oynatma hatası:", e);
                cdCircle.classList.remove('spinning');
            });
            playPauseBtn.querySelector('i').className = 'fa-solid fa-pause';
            cdCircle.classList.add('spinning');
        } else {
            playPauseBtn.querySelector('i').className = 'fa-solid fa-play';
        }
    }

    updatePlaylistHighlight();
}

// Local Player Events
localPlayerEl.addEventListener('play', () => {
    playPauseBtn.querySelector('i').className = 'fa-solid fa-pause';
    cdCircle.classList.add('spinning');
    startProgressInterval();
});
localPlayerEl.addEventListener('pause', () => {
    playPauseBtn.querySelector('i').className = 'fa-solid fa-play';
    cdCircle.classList.remove('spinning');
    stopProgressInterval();
});
localPlayerEl.addEventListener('ended', () => {
    stopProgressInterval();
    cdCircle.classList.remove('spinning');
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
    } else if (song.type === 'juke') {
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
            // If it was paused, seeking usually plays it automatically in YT API but better guarantee
            player.playVideo();
        }
    } else if (song.type === 'juke') {
        const d = localPlayerEl.duration;
        if (d > 0) {
            localPlayerEl.currentTime = d * perc;
            localPlayerEl.play();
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
    } else if (song.type === 'juke') {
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
        playlistEl.innerHTML = `<li class="empty-state">Henüz şarkı yok</li>`;
        currentTitleEl.textContent = 'Şu An Çalmıyor';
        updateProgressUI(0, 0);
        return;
    }

    playlist.forEach((song, index) => {
        const li = document.createElement('li');
        li.className = `playlist-item ${index === currentIndex ? 'active' : ''}`;

        let icon = song.type === 'youtube' ? 'fa-brands fa-youtube' : 'fa-solid fa-cloud';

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

window.removeSong = (index) => {
    event.stopPropagation();

    playlist.splice(index, 1);
    savePlaylist(); // this calls renderPlaylist()

    if (playlist.length === 0) {
        if (isPlayerReady) player.stopVideo();
        localPlayerEl.pause();
        localPlayerEl.src = '';
        renderPlaylist();
        playPauseBtn.querySelector('i').className = 'fa-solid fa-play';
        cdCircle.classList.remove('spinning');
    } else {
        if (index === currentIndex) {
            // Deleted currently playing track
            loadSong(index >= playlist.length ? 0 : index, false);
        } else if (index < currentIndex) {
            currentIndex--;
            updatePlaylistHighlight();
        }
    }
};

// Intentionally init rendering early
if (!isPlayerReady) renderPlaylist();
