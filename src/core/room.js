import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();

/**
 * Loads rooms/<id>/room.glb and finds the named objects from the Blender template:
 *   player_spawn  - where the player stands
 *   door          - the door leaf (origin on the hinge side)
 *   door_anchor   - centre of the doorway on the inside of the wall, -Z points out of the room
 *   door_exit     - point inside the dark chamber the player glides towards
 */
export async function loadRoom(id) {
  const gltf = await loader.loadAsync(`./rooms/${id}/room.glb`);
  const root = gltf.scene;
  root.updateMatrixWorld(true);

  const find = (name) => root.getObjectByName(name) ?? null;
  const room = {
    id,
    root,
    gltf,
    spawn: find('player_spawn'),
    door: find('door'),
    doorAnchor: find('door_anchor'),
    exit: find('door_exit'),
    mixer: new THREE.AnimationMixer(root),
    clips: gltf.animations,
    find,
  };
  if (!room.door) console.warn(`[${id}] no object called "door" in room.glb`);
  if (!room.spawn) console.warn(`[${id}] no object called "player_spawn" in room.glb`);
  return room;
}

/** Free GPU memory used by a room. */
export function disposeRoom(room) {
  room.mixer.stopAllAction();
  room.root.removeFromParent();
  room.root.traverse((o) => {
    o.geometry?.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
      m.dispose();
    }
  });
}
