import * as THREE from 'three';
import { loadRoom, disposeRoom } from './room.js';
import { createDoor, createDoorwayHitbox } from './door.js';

// Every src/rooms/<id>/puzzle.js is found automatically. Rooms without one just have an unlocked door.
const puzzleModules = import.meta.glob('../rooms/*/puzzle.js');

/**
 * Runs the diary: load a room, let its puzzle run, open the door,
 * glide into the dark chamber, fade to black, load the next room.
 */
export function createGame(app) {
  const { scene, rig, input, fader } = app;
  let rooms = [];
  let index = 0;
  let current = null; // { room, door, cleanup: [] }
  let busy = false;

  const hintEl = document.getElementById('hint');
  const hint = (text) => { if (hintEl && text) { hintEl.textContent = text; hintEl.style.opacity = '1'; } };

  async function start() {
    const res = await fetch('./rooms/rooms.json');
    rooms = (await res.json()).rooms;
    const fromUrl = new URLSearchParams(location.search).get('room'); // e.g. ?room=003-observatory
    const i = rooms.findIndex((r) => r.id === fromUrl);
    await enter(i >= 0 ? i : 0);
  }

  async function enter(i) {
    busy = true;
    index = i;
    const info = rooms[index];
    if (current) leave();

    let room;
    try {
      room = await loadRoom(info.id);
    } catch (err) {
      console.error(err);
      hint(`Could not load rooms/${info.id}/room.glb`);
      busy = false;
      return;
    }
    scene.add(room.root);
    placePlayer(room);

    const cleanup = [];
    const door = room.door ? createDoor(room.door) : null;
    current = { room, door, cleanup, knockListeners: [] };
    cleanup.push(app.onUpdate((dt) => { room.mixer.update(dt); door?.update(dt); }));

    if (door) {
      input.addInteractable(door.mesh, () => onDoorClicked());
      const hitbox = createDoorwayHitbox(room);
      if (hitbox) input.addInteractable(hitbox, () => { if (door.state === 'open') walkThrough(); });
    }

    hint(info.hint ?? 'Click the door'); // a puzzle can replace this with kit.hint()
    await runPuzzle(info, room, door, cleanup);
    await fader.fadeTo(0, 1.0);
    busy = false;
  }

  function leave() {
    input.clearInteractables();
    for (const fn of current.cleanup) { try { fn?.(); } catch (e) { console.error(e); } }
    disposeRoom(current.room);
    current = null;
  }

  /** Put the rig on player_spawn, facing the door. */
  function placePlayer(room) {
    const pos = new THREE.Vector3();
    room.spawn?.getWorldPosition(pos);
    rig.position.set(pos.x, 0, pos.z);
    let yaw = 0;
    if (room.doorAnchor) {
      const d = room.doorAnchor.getWorldPosition(new THREE.Vector3()).sub(pos);
      yaw = Math.atan2(-d.x, -d.z);
    }
    rig.rotation.set(0, yaw, 0);
    input.resetLook(0);
  }

  function onDoorClicked() {
    if (busy || !current?.door) return;
    const { door } = current;
    if (door.state === 'locked') {
      door.rattle();
      for (const fn of current.knockListeners) fn();
    } else if (door.state === 'closed') {
      door.open();
      hint('Step through when you are ready');
    } else if (door.state === 'open') {
      walkThrough();
    }
  }

  /** Short, slow glide into the chamber while fading to black, then load the next room. */
  async function walkThrough() {
    if (busy || !current) return;
    busy = true;
    const { room } = current;
    const from = rig.position.clone();
    const to = from.clone();
    if (room.exit) {
      const exit = room.exit.getWorldPosition(new THREE.Vector3());
      to.set(exit.x, 0, exit.z).sub(from).multiplyScalar(0.6).add(from); // only part of the way
    }
    let t = 0;
    const stop = app.onUpdate((dt) => {
      t = Math.min(t + dt / 1.6, 1);
      const e = t * t * (3 - 2 * t);
      rig.position.lerpVectors(from, to, e);
    });
    await fader.fadeTo(1, 1.1);
    stop();
    await enter((index + 1) % rooms.length);
  }

  async function runPuzzle(info, room, door, cleanup) {
    const load = puzzleModules[`../rooms/${info.id}/puzzle.js`];
    if (!load) return;
    const mod = await load();
    const kit = createKit(room, door, cleanup);
    const result = await mod.default?.(kit);
    if (typeof result === 'function') cleanup.push(result);
  }

  /** The toolbox each puzzle.js receives. Grows as the diary grows. */
  function createKit(room, door, cleanup) {
    return {
      THREE,
      room: room.root,
      /** Find an object by its Blender name. */
      get: (name) => room.find(name),
      /** Run `fn` when the object (or anything inside it) is clicked / pointed at + trigger. */
      onClick(nameOrObject, fn) {
        const obj = typeof nameOrObject === 'string' ? room.find(nameOrObject) : nameOrObject;
        if (!obj) return console.warn(`onClick: no object "${nameOrObject}"`);
        input.addInteractable(obj, fn);
      },
      /** Called when the player tries the door while it's locked. */
      onKnock(fn) { current.knockListeners.push(fn); },
      lockDoor: () => door?.lock(),
      unlockDoor: () => door?.unlock(),
      openDoor: () => door?.open(),
      /** Play an animation clip exported from Blender (the Action name). */
      play(clipName, { loop = false } = {}) {
        const clip = THREE.AnimationClip.findByName(room.clips, clipName);
        if (!clip) return console.warn(`play: no animation "${clipName}"`);
        const action = room.mixer.clipAction(clip);
        action.reset();
        action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
        action.clampWhenFinished = !loop;
        action.play();
        return action;
      },
      /** Run something every frame while this room is active. */
      onUpdate(fn) { cleanup.push(app.onUpdate(fn)); },
      /** Show a short text hint (desktop). */
      hint,
    };
  }

  return { start };
}
