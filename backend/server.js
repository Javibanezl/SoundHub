const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const app = express();

app.use(cors());
app.use(express.json());

// ---------------------------
// Inicializar base de datos
// ---------------------------
const db = new sqlite3.Database('./soundhub.db', (err) => {
    if (err) {
        console.error('Error al conectar con la base de datos:', err.message);
    } else {
        console.log('Base de datos conectada correctamente.');
    }
});

// Crear tabla de usuarios
db.run(`
    CREATE TABLE IF NOT EXISTS usuarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL,
        rol TEXT DEFAULT 'free'
    )
`);

// Crear tabla de Playlists
db.run(`
    CREATE TABLE IF NOT EXISTS playlists (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        nombre TEXT NOT NULL,
        FOREIGN KEY(user_id) REFERENCES usuarios(id)
    )
`);

// Crear tabla de Canciones (Catálogo general)
db.run(`
    CREATE TABLE IF NOT EXISTS canciones (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        artista_id INTEGER NOT NULL,
        titulo TEXT NOT NULL,
        genero TEXT,
        reproducciones INTEGER DEFAULT 0,
        FOREIGN KEY(artista_id) REFERENCES usuarios(id)
    )
`);

// ✅ CORRECCIÓN CRÍTICA: Tabla playlist_canciones con 'fecha_agregado'
db.run(`
    CREATE TABLE IF NOT EXISTS playlist_canciones (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        playlist_id INTEGER NOT NULL,
        cancion_titulo TEXT NOT NULL,
        cancion_artista TEXT NOT NULL,
        fecha_agregado DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(playlist_id) REFERENCES playlists(id) ON DELETE CASCADE
    )
`);

// ---------------------------
// ENDPOINTS
// ---------------------------

// Registro
app.post('/register', (req, res) => {
    const { username, email, password, adminKey } = req.body;
    let rol = "free";
    if (email === "admin@soundhub.cl" && adminKey === "SUPERADMIN123") rol = "admin";
    else if (email.endsWith("@artista.cl")) rol = "artista";
    else if (email.toLowerCase().includes("premium")) rol = "premium";

    db.run(`INSERT INTO usuarios (username, email, password, rol) VALUES (?, ?, ?, ?)`,
        [username, email, password, rol],
        function (err) {
            if (err) return res.status(400).json({ error: 'Email ya registrado.' });
            res.json({ message: 'Registro exitoso', userId: this.lastID, rol });
        }
    );
});

// Login
app.post('/login', (req, res) => {
    const { email, password } = req.body;
    db.get(`SELECT * FROM usuarios WHERE email = ? AND password = ?`, [email, password], (err, row) => {
        if (err || !row) return res.status(401).json({ error: 'Credenciales incorrectas' });
        res.json({ message: 'Login exitoso', userId: row.id, username: row.username, rol: row.rol || 'free' });
    });
});

// Endpoints básicos
app.get('/usuarios', (req, res) => {
    db.all(`SELECT id, username, email, rol FROM usuarios`, [], (err, rows) => res.json(rows));
});

app.put('/usuarios/:id/rol', (req, res) => {
    db.run(`UPDATE usuarios SET rol = ? WHERE id = ?`, [req.body.rol, req.params.id], function(err) {
        if (err) return res.status(500).json({ error: 'Error' });
        res.json({ message: 'Rol actualizado' });
    });
});

// Playlists
app.post('/playlists', (req, res) => {
    const { userId, nombre } = req.body;
    db.run(`INSERT INTO playlists (user_id, nombre) VALUES (?, ?)`, [userId, nombre], function (err) {
        if (err) return res.status(500).json({ error: 'Error' });
        res.json({ message: 'Playlist creada', playlistId: this.lastID });
    });
});

app.get('/playlists/:userId', (req, res) => {
    db.all(`SELECT * FROM playlists WHERE user_id = ?`, [req.params.userId], (err, rows) => res.json(rows));
});

// ✅ CORRECCIÓN CRÍTICA: Agregar canción a playlist (Nombres de columnas coinciden)
app.post('/playlists/:playlistId/canciones', (req, res) => {
    const { playlistId } = req.params;
    const { titulo, artista } = req.body;
    
    // Usamos cancion_titulo y cancion_artista
    db.run(`INSERT INTO playlist_canciones (playlist_id, cancion_titulo, cancion_artista) VALUES (?, ?, ?)`,
        [playlistId, titulo, artista],
        function(err) {
            if (err) {
                console.error(err);
                return res.status(500).json({ error: 'Error al agregar canción' });
            }
            res.json({ message: 'Canción agregada', cancionId: this.lastID });
        }
    );
});

app.get('/playlists/:playlistId/canciones', (req, res) => {
    // Ordenamos por fecha_agregado (que ahora sí existe)
    db.all(`SELECT * FROM playlist_canciones WHERE playlist_id = ? ORDER BY fecha_agregado DESC`, 
        [req.params.playlistId], (err, rows) => {
            if(err) return res.status(500).json({error: err.message});
            res.json(rows);
        });
});

app.delete('/playlists/:playlistId/canciones/:cancionId', (req, res) => {
    db.run(`DELETE FROM playlist_canciones WHERE id = ?`, [req.params.cancionId], (err) => {
        if(err) return res.status(500).json({error: 'Error'});
        res.json({ message: 'Eliminada' });
    });
});

app.delete('/playlists/:playlistId', (req, res) => {
    db.run(`DELETE FROM playlists WHERE id = ?`, [req.params.playlistId], (err) => {
        if(err) return res.status(500).json({error: 'Error'});
        res.json({ message: 'Playlist eliminada' });
    });
});

// Artistas
app.post('/canciones', (req, res) => {
    const { artista_id, titulo, genero } = req.body;
    db.run(`INSERT INTO canciones (artista_id, titulo, genero) VALUES (?, ?, ?)`, [artista_id, titulo, genero], function(err) {
        if(err) return res.status(500).json({error: 'Error'});
        res.json({ message: 'Subida exitosa', songId: this.lastID });
    });
});

app.get('/canciones/:artista_id', (req, res) => {
    db.all(`SELECT * FROM canciones WHERE artista_id = ?`, [req.params.artista_id], (err, rows) => res.json(rows));
});

app.delete('/canciones/:id', (req, res) => {
    db.run(`DELETE FROM canciones WHERE id = ?`, [req.params.id], (err) => {
        if(err) return res.status(500).json({error: 'Error'});
        res.json({ message: 'Eliminada' });
    });
});

app.listen(3000, () => {
    console.log('🚀 Servidor Listo en http://localhost:3000');
});