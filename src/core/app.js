import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { createInput } from './input.js';
import { createFader } from './fader.js';

const EYE_HEIGHT = 1.6; // desktop camera height in metres (in VR the headset decides)

/**
 * Sets up everything that exists once for the whole experience:
 * renderer, scene, the player "rig", lights, VR button, input and the fade-to-black sphere.
 */
export function createApp() {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  renderer.xr.setFoveation(1); // fixed foveated rendering: cheaper edges of the view on Quest
  document.body.appendChild(renderer.domElement);
  document.body.appendChild(VRButton.createButton(renderer, { optionalFeatures: ['hand-tracking'] }));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);

  // The rig is "where the player stands". Rooms move the rig, never the camera directly.
  const rig = new THREE.Group();
  scene.add(rig);
  const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 100);
  camera.position.set(0, EYE_HEIGHT, 0);
  rig.add(camera);

  // Temporary lighting until rooms have baked light.
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x403830, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(2, 4, 1);
  scene.add(sun);

  // Ears on the player's head. Browsers only allow sound after the user has interacted,
  // so audio is unlocked on the first click / tap / Enter VR.
  const listener = new THREE.AudioListener();
  camera.add(listener);
  const audioUnlocked = new Set();
  const unlockAudio = async () => {
    if (listener.context.state !== 'running') await listener.context.resume().catch(() => {});
    if (listener.context.state === 'running') for (const fn of audioUnlocked) fn();
  };
  window.addEventListener('pointerdown', unlockAudio);
  window.addEventListener('keydown', unlockAudio);

  const fader = createFader(camera);
  const input = createInput({ renderer, scene, rig, camera });

  // When leaving VR, put the desktop camera back at eye height.
  renderer.xr.addEventListener('sessionend', () => {
    camera.position.set(0, EYE_HEIGHT, 0);
    input.resetLook();
  });
  renderer.xr.addEventListener('sessionstart', () => {
    document.getElementById('hint')?.style.setProperty('opacity', '0');
    unlockAudio();
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Per-frame callbacks (animations, door, fades...)
  const updaters = new Set();
  const timer = new THREE.Timer();
  const debug = createDebugOverlay(renderer);
  renderer.setAnimationLoop((time) => {
    timer.update(time);
    const dt = Math.min(timer.getDelta(), 0.1);
    input.update(dt);
    fader.update(dt);
    for (const fn of updaters) fn(dt);
    renderer.render(scene, camera);
    debug?.update(dt);
  });

  return {
    THREE, renderer, scene, rig, camera, input, fader, listener,
    onUpdate(fn) { updaters.add(fn); return () => updaters.delete(fn); },
    /** Run fn once audio is allowed (immediately if it already is). Returns an unsubscribe function. */
    onAudioUnlocked(fn) {
      if (listener.context.state === 'running') fn();
      audioUnlocked.add(fn); return () => audioUnlocked.delete(fn);
    },
  };
}

// Add ?debug to the URL to see draw calls, triangles and FPS (desktop only).
function createDebugOverlay(renderer) {
  if (!new URLSearchParams(location.search).has('debug')) return null;
  const el = document.createElement('div');
  el.id = 'debug';
  document.body.appendChild(el);
  let t = 0, frames = 0;
  return {
    update(dt) {
      t += dt; frames++;
      if (t < 0.5) return;
      const { calls, triangles } = renderer.info.render;
      el.textContent = `fps ${Math.round(frames / t)}\ndraw calls ${calls}\ntriangles ${triangles}`;
      t = 0; frames = 0;
    },
  };
}
