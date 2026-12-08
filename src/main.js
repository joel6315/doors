import { createApp } from './core/app.js';
import { createGame } from './core/game.js';

const app = createApp();
const game = createGame(app);
game.start();

// ?debug also exposes the app in the browser console (window.doors) for troubleshooting
if (new URLSearchParams(location.search).has('debug')) window.doors = { app, game };
