# Doors

A diary of small VR puzzle rooms for the Meta Quest browser, built with three.js and Vite.

## One-time setup (Windows)

1. Install **Node.js** (the "LTS" version) from https://nodejs.org
2. Install **Git** from https://git-scm.com (the default options are fine)
3. Install **VS Code** from https://code.visualstudio.com (recommended editor)
4. Unzip this folder somewhere sensible, e.g. `Documents\Projects\doors`
5. Open the folder in VS Code, then open a terminal there (**Terminal → New Terminal**) and run:

   ```
   npm install
   ```

## Run it on your PC

```
npm run dev
```

Open http://localhost:5173 in your browser. Drag to look around, click to interact.
Add `?debug` to the address (http://localhost:5173/?debug) to see FPS, draw calls and triangles.
Add `?room=001-first-room` to jump straight to a specific room.

Tip: the **Immersive Web Emulator** extension for Chrome/Edge (by Meta) fakes a Quest headset,
so you can test the VR mode without putting the headset on.

## Run it on your Quest

WebXR only works on secure pages, so there are two ways:

**A) USB cable (recommended)**
1. Enable developer mode on the Quest (Meta Horizon phone app → Devices → Developer mode).
2. Install the Android platform tools (adb), connect the Quest by USB and allow the connection in the headset.
3. Run `npm run dev`, then in a second terminal: `adb reverse tcp:5173 tcp:5173`
4. On the Quest, open the browser and go to http://localhost:5173, then press **Enter VR**.

Bonus: open `chrome://inspect` on your PC to see the Quest browser's console and errors.

**B) Wi-Fi**
1. Run `npm run dev:quest`. It prints a "Network" address like `https://192.168.1.23:5173`.
2. Open that address in the Quest browser. Accept the certificate warning once (Advanced → Proceed).

## Adding your room from Blender

1. In Blender, select everything in the **Room** collection (room_shell, door_anchor, door, door_exit, player_spawn).
2. **File → Export → glTF 2.0 (.glb)** with these options:
   - Format: **glTF Binary (.glb)**
   - Include → Limit to: **Selected Objects**, and tick **Custom Properties**
   - Transform: **+Y Up** (default)
   - Data → Mesh: **Apply Modifiers** (on by default)
   - Uncheck Cameras and Punctual Lights
3. Save it as `public/rooms/001-first-room/room.glb` (overwrite the test room).
4. The browser reloads automatically.

The code finds these objects by name, so keep them: `player_spawn`, `door`, `door_anchor`, `door_exit`.

## Adding a new room

1. Export the room to `public/rooms/002-your-room/room.glb`
2. Add it to `public/rooms/rooms.json`:
   ```json
   { "rooms": [
       { "id": "001-first-room", "title": "The First Room" },
       { "id": "002-your-room", "title": "Your Room" }
   ] }
   ```
3. Optional: add a puzzle in `src/rooms/002-your-room/puzzle.js` (copy the one from room 001).
   Without a puzzle file, the door is simply unlocked.

## Publishing to GitHub Pages

1. On github.com create a new repository called `doors` (empty, no README).
2. In the project folder:
   ```
   git init
   git add .
   git commit -m "First room"
   git branch -M main
   git remote add origin https://github.com/YOUR-NAME/doors.git
   git push -u origin main
   ```
3. On GitHub: repository **Settings → Pages → Source: GitHub Actions**.
4. A minute later the site is live at `https://YOUR-NAME.github.io/doors/`. Open it on the Quest.

From then on, every `git push` publishes automatically.

## Project layout

```
public/rooms/rooms.json            the list of rooms, in order
public/rooms/<id>/room.glb         each room, exported from Blender
src/rooms/<id>/puzzle.js           optional puzzle logic for that room
src/core/app.js                    renderer, VR button, lights, player rig
src/core/game.js                   room order, door, walk-through, puzzle toolbox (kit)
src/core/door.js                   door states and swing animation
src/core/input.js                  mouse look/click and VR controllers/hands
src/core/fader.js                  fade to black
src/core/room.js                   loading and unloading rooms
.github/workflows/deploy.yml       automatic publishing to GitHub Pages
```

## The puzzle toolbox (`kit`)

```js
export default function setup(kit) {
  kit.lockDoor();                         // door starts locked
  kit.onClick('crystal_red', () => {});   // click an object by its Blender name
  kit.onKnock(() => {});                  // player tried the locked door
  kit.unlockDoor();  kit.openDoor();
  kit.play('drawer_open');                // play a Blender Action
  kit.onUpdate((dt) => {});               // run every frame
  kit.hint('Some text');                  // on-screen hint (desktop)
}
```
