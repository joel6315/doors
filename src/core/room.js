import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();

/**
 * Loads rooms/<id>/room.glb and finds the named objects from Blender:
 *   player_spawn...  - where the player stands (the first one, alphabetically, is used)
 *   door             - the door leaf (origin on the hinge side)      [optional]
 *   door_anchor      - centre of the doorway, -Z points out of the room [optional]
 *   door_exit        - point inside the dark chamber                 [optional]
 *
 * Material and object conventions:
 *   baked_*          - baked textures (colour + light already in the image): shown unlit
 *   tv_screen_<clip> - plays rooms/<id>/<clip>.mp4 on that mesh
 */
export async function loadRoom(id) {
  const gltf = await loader.loadAsync(`./rooms/${id}/room.glb`);
  const root = gltf.scene;
  root.updateMatrixWorld(true);

  const find = (name) => root.getObjectByName(name) ?? null;
  const spawns = [];
  root.traverse((o) => { if (o.name.startsWith('player_spawn')) spawns.push(o); });
  spawns.sort((a, b) => a.name.localeCompare(b.name));

  const room = {
    id,
    root,
    gltf,
    spawn: spawns[0] ?? null,
    spawns,
    door: find('door'),
    doorAnchor: find('door_anchor'),
    exit: find('door_exit'),
    mixer: new THREE.AnimationMixer(root),
    clips: gltf.animations,
    videos: [],
    find,
  };
  prepareMaterials(room);
  if (!room.spawn) console.warn(`[${id}] no "player_spawn" object in room.glb`);
  return room;
}

function prepareMaterials(room) {
  room.root.traverse((o) => {
    if (!o.isMesh) return;

    // Video screens
    if (o.name.startsWith('tv_screen_')) {
      const clip = o.name.slice('tv_screen_'.length);
      const video = document.createElement('video');
      video.src = `./rooms/${room.id}/${clip}.mp4`;
      video.loop = true;
      video.muted = true;          // muted videos are allowed to autoplay
      video.playsInline = true;
      video.crossOrigin = 'anonymous';
      const texture = new THREE.VideoTexture(video);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.flipY = false;       // glTF UV convention
      o.material.dispose?.();
      o.material = new THREE.MeshBasicMaterial({ map: texture, name: `video_${clip}` });
      room.videos.push(video);
      playWhenAllowed(video);
      return;
    }

    // baked_* and unlit_* materials: show the texture exactly as it is, no lighting on top.
    // unlit_* keeps transparency (e.g. clouds with an alpha channel) and is drawn behind the room.
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const swapped = mats.map((m) => {
      const name = m?.name ?? '';
      if (!name.startsWith('baked_') && !name.startsWith('unlit_')) return m;
      const map = m.emissiveMap ?? m.map;
      const transparent = name.startsWith('unlit_') && (m.transparent || /cloud/i.test(name));
      const basic = new THREE.MeshBasicMaterial({
        map, name, transparent,
        depthWrite: !transparent,
        side: name.startsWith('unlit_') ? THREE.DoubleSide : THREE.FrontSide,
        fog: false,
      });
      if (name.startsWith('unlit_')) o.renderOrder = transparent ? -1 : -2; // sky first, then clouds, then the room
      m.dispose();
      return basic;
    });
    o.material = Array.isArray(o.material) ? swapped : swapped[0];
  });
}

/** Browsers may block video until the user interacts once; retry on the first click / Enter VR. */
function playWhenAllowed(video) {
  video.play().catch(() => {
    const retry = () => { video.play().catch(() => {}); window.removeEventListener('pointerdown', retry); };
    window.addEventListener('pointerdown', retry);
  });
}

/** Free GPU memory used by a room. */
export function disposeRoom(room) {
  room.mixer.stopAllAction();
  for (const v of room.videos) { v.pause(); v.removeAttribute('src'); v.load(); }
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
