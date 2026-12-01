# AGENTS.md

This file provides guidance to WARP (warp.dev) when working with code in this repository.

## Project Overview

3DRun is a multiplayer 3D game server built with Node.js, Express, and Socket.IO. It enables real-time communication between multiple game clients for collaborative gameplay.

## Development Commands

**Start development server:**
```bash
npm run dev
```

**Start production server:**
```bash
npm start
```

**Install dependencies:**
```bash
npm install
```

## Architecture

The application uses:
- **Express.js** - HTTP server framework
- **Socket.IO** - Real-time bidirectional communication for multiplayer events
- **CORS** - Cross-origin resource sharing support

The main entry point is `server.js`, which initializes the Express server and Socket.IO connections for game synchronization across clients.
