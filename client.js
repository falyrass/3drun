// client.js - Client Socket.IO pour 3D Run Multijoueur (Render + Vercel static)
//
// Pour pointer vers le serveur Render depuis le front Vercel :
//   window.__SERVER_URL__ = 'https://<ton-service>.onrender.com'
// (injecté avant ce script, ou via un <script> inline dans index.html)

export class MultiplayerClient {
  constructor() {
    this.socket = null;
    this.serverUrl = null;
    this.playerId = null;
    this.playerPseudo = '';
    this.otherPlayers = {};
    this.onPlayerJoined = null;
    this.onPlayerUpdate = null;
    this.onPlayerDisconnected = null;
  }

  resolveServerUrl() {
    // 1. Variable globale injectée (recommandé pour Vercel -> Render)
    if (typeof window !== 'undefined' && window.__SERVER_URL__) {
      return window.__SERVER_URL__;
    }
    // 2. Meta tag éventuel
    const meta = typeof document !== 'undefined' &&
      document.querySelector('meta[name="server-url"]');
    if (meta && meta.content) return meta.content;
    // 3. Même origine (cas où le front est servi par le serveur Render)
    return window.location.origin;
  }

  connect(pseudo = 'Joueur', color = 0xFFFFFF) {
    return new Promise((resolve, reject) => {
      try {
        this.serverUrl = this.resolveServerUrl();
        console.log(`[🔗] Connexion Socket.IO à: ${this.serverUrl}`);

        const script = document.createElement('script');
        script.src = 'https://cdn.socket.io/4.7.5/socket.io.min.js';
        script.onload = () => {
          this.socket = io(this.serverUrl, {
            transports: ['websocket', 'polling'],
            reconnection: true,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 5000,
            reconnectionAttempts: 5,
          });
          this.playerColor = color;
          this.playerPseudo = pseudo;
          this.setupListeners();

          this.socket.once('connect', () => resolve());
          this.socket.once('connect_error', (error) => reject(error));
        };
        script.onerror = reject;
        document.head.appendChild(script);
      } catch (err) {
        reject(err);
      }
    });
  }

  setupListeners() {
    this.socket.on('connect', () => {
      this.playerId = this.socket.id;
      console.log(`[✓] Connecté: ${this.playerId}`);
      this.socket.emit('setPlayerInfo', { pseudo: this.playerPseudo, color: this.playerColor });
    });

    this.socket.on('playersExist', (players) => {
      console.log(`[📊] ${Object.keys(players).length} joueurs en ligne`);
      Object.values(players).forEach((player) => {
        if (player.id !== this.playerId) {
          this.otherPlayers[player.id] = player;
          if (this.onPlayerJoined) this.onPlayerJoined(player);
        }
      });
    });

    this.socket.on('playerJoined', (player) => {
      this.otherPlayers[player.id] = player;
      if (this.onPlayerJoined) this.onPlayerJoined(player);
    });

    this.socket.on('otherPlayerUpdate', (data) => {
      if (data.id !== this.playerId) {
        this.otherPlayers[data.id] = { ...this.otherPlayers[data.id], ...data };
        if (this.onPlayerUpdate) this.onPlayerUpdate(data);
      }
    });

    this.socket.on('playerDisconnected', (playerId) => {
      delete this.otherPlayers[playerId];
      if (this.onPlayerDisconnected) this.onPlayerDisconnected(playerId);
    });

    this.socket.on('reconnect', () => console.log('[🔄] Reconnecté'));
    this.socket.on('connect_error', (error) => console.error('[✗] Erreur:', error));
  }

  sendPlayerUpdate(position, rotation, animation = 'idle') {
    if (this.socket) this.socket.emit('playerUpdate', { position, rotation, animation, timestamp: Date.now() });
  }

  sendChat(message) {
    if (this.socket) this.socket.emit('chat', message);
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      console.log('[✗] Déconnecté');
    }
  }

  getOtherPlayers() { return Object.values(this.otherPlayers); }
  getPlayerCount() { return Object.keys(this.otherPlayers).length + 1; }
}
