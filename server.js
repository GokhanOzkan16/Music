const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
// Serve static files (HTML, CSS, JS, local MP3s)
app.use(express.static(path.join(__dirname, '')));

const PLAYLIST_FILE = path.join(__dirname, 'playlist.json');
const LOCAL_DIR = path.join(__dirname, 'local');

// Ensure local directory exists
if (!fs.existsSync(LOCAL_DIR)) {
    fs.mkdirSync(LOCAL_DIR);
}

// Load or Initialize playlist
function getPlaylist() {
    if (!fs.existsSync(PLAYLIST_FILE)) {
        return [];
    }
    const data = fs.readFileSync(PLAYLIST_FILE, 'utf-8');
    return data ? JSON.parse(data) : [];
}

function savePlaylist(playlist) {
    fs.writeFileSync(PLAYLIST_FILE, JSON.stringify(playlist, null, 2));
}

// Ensure playlist is clean of local files that might have been deleted,
// but keep YouTube links. We'll reconstruct local files dynamically to ensure they're up-to-date.
function getMergedPlaylist() {
    let ytPlaylist = getPlaylist().filter(song => song.type === 'youtube');

    // Read local files
    const files = fs.readdirSync(LOCAL_DIR);
    const localSongs = files
        .filter(file => file.endsWith('.mp3'))
        .map(file => {
            return {
                id: file, // Use filename as ID
                title: file.replace('.mp3', ''),
                type: 'local',
                url: `/local/${encodeURIComponent(file)}`
            };
        });

    return [...ytPlaylist, ...localSongs];
}

// API Routes
app.get('/api/playlist', (req, res) => {
    res.json(getMergedPlaylist());
});

app.post('/api/playlist', (req, res) => {
    const song = req.body;

    // We only add youtube links manually. Local links are read automatically.
    if (song.type === 'youtube') {
        const playlist = getPlaylist();
        // Avoid duplicates
        if (!playlist.some(s => s.id === song.id && s.type === 'youtube')) {
            playlist.push(song);
            savePlaylist(playlist);
        }
        res.status(201).json(getMergedPlaylist());
    } else {
        res.status(400).json({ error: 'Only YouTube links can be added via JSON' });
    }
});

app.delete('/api/playlist/:id', (req, res) => {
    const { id } = req.params;
    const { type } = req.query; // Check if deleting youtube or local

    if (type === 'youtube') {
        let playlist = getPlaylist();
        playlist = playlist.filter(song => !(song.id === id && song.type === 'youtube'));
        savePlaylist(playlist);
        res.json(getMergedPlaylist());
    } else if (type === 'local') {
        const filePath = path.join(LOCAL_DIR, id);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            res.json(getMergedPlaylist());
        } else {
            res.status(404).json({ error: 'File not found' });
        }
    } else {
        res.json(getMergedPlaylist());
    }
});

// For MP3 Uploads using Multer
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, LOCAL_DIR);
    },
    filename: function (req, file, cb) {
        // Keeps original filename
        cb(null, file.originalname);
    }
});
const upload = multer({ storage: storage });

app.post('/api/upload-mp3', upload.single('mp3File'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }
    res.status(201).json(getMergedPlaylist());
});

app.listen(PORT, () => {
    console.log(`VibeStream Server running at http://localhost:${PORT}`);
});
