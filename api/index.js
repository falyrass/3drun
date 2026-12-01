// api/index.js - Handler serverless Vercel pour Socket.IO
// NOTE: Socket.IO en serverless a des limitations (pas d'état partagé, pas de WebSocket
// persistant entre invocations). Le multijoueur fonctionnera mal sous Vercel.
// Pour un vrai temps réel, utiliser un serveur persistant (Render, Railway, Fly.io).

const http = require('http');
const { Server } = require('socket.io');

// Réutilise l'instance entre invocations "chaudes" (best effort)
let io;

function initSocket(server) {
  if (io) return io;

  io = new Server(server, {
    path: '/api/socket.io',
    cors: { origin: '*', methods: ['GET', 'POST'] },
    // Pas de transport WebSocket fiable en serverless -> polling uniquement
    transports: ['polling'],
    allowUpgrades: false,
    addTrailingSlash: false,
    // Réduire les heartbeats pour les fonctions courtes
    pingInterval: 10000,
    pingTimeout: 8000,
  });

  const players = {};

  io.on('connection', (socket) => {
    socket.emit('playersExist', players);

    socket.on('setPlayerInfo', (data) => {
      players[socket.id] = players[socket.id] || {
        id: socket.id,
        position: { x: 0, y: 0, z: 0 },
        rotation: 0,
      };
      players[socket.id].pseudo = data.pseudo;
      players[socket.id].color = data.color;
      socket.broadcast.emit('playerJoined', players[socket.id]);
      socket.broadcast.emit('newPlayerJoined', socket.id);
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
      delete players[socket.id];
      io.emit('playerDisconnected', socket.id);
    });

    socket.on('ping', () => socket.emit('pong'));
  });

  return io;
}

module.exports = (req, res) => {
  // Route de santé
  if (req.url === '/api/health' || req.url === '/health') {
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({
      status: 'ok',
      transport: 'socket.io (serverless/polling)',
      timestamp: new Date(),
    }));
  }

  // Tout le reste : laisser Socket.IO gérer via le handler
  const server = http.createServer((req2, res2) => {
    res2.writeHead(404);
    res2.end();
  });
  const sio = initSocket(server);
  sio.engine.handleRequest(req, res);
};
