// server.js - Serveur Socket.IO pour 3D Run Multijoueur (Render-ready)
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);

// Origines autorisées : local, Vercel prod, et tout si ALLOW_ALL
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '*')
  .split(',')
  .map((s) => s.trim());

const io = socketIo(server, {
  cors: {
    origin: allowedOrigins.includes('*') ? true : allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['websocket', 'polling'], // WebSocket réel disponible sur Render
});

app.use(cors({ origin: allowedOrigins.includes('*') ? true : allowedOrigins }));

// Pas de cache pour HTML/JS/CSS
app.use((req, res, next) => {
  if (/\.(js|html|css)$/.test(req.path)) {
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
  }
  next();
});

app.use(express.static(__dirname));

// --- Routes de santé / stats ---
const startedAt = Date.now();
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    uptime: Math.round((Date.now() - startedAt) / 1000),
    playersConnected: Object.keys(players).length,
    timestamp: new Date(),
  });
});

app.get('/stats', (req, res) => {
  res.json({
    playersOnline: Object.keys(players).length,
    players: Object.values(players).map((p) => ({ id: p.id, pseudo: p.pseudo })),
  });
});

// --- Multijoueur ---
const players = {};

io.on('connection', (socket) => {
  console.log(`[✓] Joueur connecté: ${socket.id}`);
  socket.emit('playersExist', players);

  socket.on('setPlayerInfo', (data) => {
    if (players[socket.id]) {
      players[socket.id].pseudo = data.pseudo;
      players[socket.id].color = data.color;
    } else {
      players[socket.id] = {
        id: socket.id,
        pseudo: data.pseudo,
        color: data.color,
        position: { x: 0, y: 0, z: 0 },
        rotation: 0,
      };
    }
    socket.broadcast.emit('playerJoined', players[socket.id]);
    socket.broadcast.emit('newPlayerJoined', socket.id);
    console.log(`[🎮] "${data.pseudo}" rejoint (${socket.id})`);
  });

  socket.on('playerUpdate', (data) => {
    players[socket.id] = { ...(players[socket.id] || { id: socket.id }), ...data };
    socket.broadcast.emit('otherPlayerUpdate', { id: socket.id, ...data });
  });

  socket.on('chat', (message) => {
    io.emit('chat', {
      playerId: socket.id,
      playerPseudo: players[socket.id]?.pseudo || 'Joueur',
      message,
      timestamp: new Date(),
    });
  });

  socket.on('webrtc-signal', (d) => socket.to(d.to).emit('webrtc-signal', { from: socket.id, signal: d.signal }));
  socket.on('webrtc-offer', (d) => socket.to(d.to).emit('webrtc-offer', { from: socket.id, offer: d.offer }));
  socket.on('webrtc-answer', (d) => socket.to(d.to).emit('webrtc-answer', { from: socket.id, answer: d.answer }));
  socket.on('webrtc-ice-candidate', (d) => socket.to(d.to).emit('webrtc-ice-candidate', { from: socket.id, candidate: d.candidate }));

  socket.on('disconnect', () => {
    const pseudo = players[socket.id]?.pseudo || 'Inconnu';
    delete players[socket.id];
    io.emit('playerDisconnected', socket.id);
    console.log(`[✗] ${socket.id} déconnecté (${pseudo})`);
  });

  socket.on('ping', () => socket.emit('pong'));
});

// Render fournit PORT ; bind 0.0.0.0 obligatoire
const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Serveur 3D Run sur le port ${PORT}`);
});

process.on('uncaughtException', (err) => console.error('Erreur non capturée:', err));
