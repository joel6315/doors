import { createApp } from './core/app.js';
import { createGame } from './core/game.js';

const app = createApp();
const game = createGame(app);
game.start();
