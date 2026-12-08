import * as THREE from 'three';

/**
 * Spatial sound for a room.
 *
 * Every object in room.glb whose name starts with "Sound_" is a sound marker (empties in Blender).
 * It plays rooms/<id>/sounds/<MarkerName>.mp3, positioned at the marker, so it moves with
 * whatever the marker is parented to (e.g. the rat).
 *
 * Per-room settings in rooms.json → "sounds":
 *   "default":        { "volume": 0.3, "distance": 1 }   applies to every marker
 *   "Sound_Speaker1": { "file": "Sound_Speaker.mp3", "volume": 1, "distance": 2.5 }
 *   "Sound_Rat":      { "with": "Rat_Run_Path" }         plays once each time that animation starts
 *
 *   volume   – loudness (1 = full)
 *   distance – distance in metres at which the sound is at full volume; it fades beyond that
 *   file     – file name in the sounds folder, if it differs from the marker name
 *   with     – instead of looping, play together with an animation
 */
const loader = new THREE.AudioLoader();
const buffers = new Map();

export function createRoomAudio({ listener, room, info }) {
  const settings = info.sounds ?? {};
  const defaults = { volume: 0.3, distance: 1, ...(settings.default ?? {}) };
  const sounds = [];
  const linked = new Map(); // animation name -> [audio]

  const markers = [];
  room.root.traverse((o) => { if (o.name.startsWith('Sound_')) markers.push(o); });

  const ready = Promise.all(markers.map(async (marker) => {
    const key = marker.name.replace(/_vr$/, '');        // Blender copies end in _vr
    const cfg = { ...defaults, ...(settings[key] ?? {}) };
    if (cfg.enabled === false) return;
    const url = `./rooms/${room.id}/sounds/${cfg.file ?? key + '.mp3'}`;
    let buffer;
    try {
      if (!buffers.has(url)) buffers.set(url, loader.loadAsync(url));
      buffer = await buffers.get(url);
    } catch (e) {
      console.warn(`[sound] could not load ${url}`);
      return;
    }
    const audio = new THREE.PositionalAudio(listener);
    audio.setBuffer(buffer);
    audio.setDistanceModel('inverse');
    audio.setRefDistance(cfg.distance);
    audio.setRolloffFactor(1);
    audio.setVolume(cfg.volume);
    audio.setLoop(!cfg.with);
    marker.add(audio);
    sounds.push(audio);
    if (cfg.with) {
      if (!linked.has(cfg.with)) linked.set(cfg.with, []);
      linked.get(cfg.with).push(audio);
    }
  }));

  return {
    /** Start all looping sounds together (so the two speakers stay in sync). */
    async start() {
      await ready;
      const ctx = listener.context;
      if (ctx.state !== 'running') return false;
      for (const a of sounds) if (a.getLoop() && !a.isPlaying) a.play();
      return true;
    },
    /** Called when an animation (re)starts: plays the sounds linked to it. */
    onAnimationStart(name) {
      for (const a of linked.get(name) ?? []) {
        if (listener.context.state !== 'running') return;
        if (a.isPlaying) a.stop();
        a.play();
      }
    },
    dispose() {
      for (const a of sounds) { if (a.isPlaying) a.stop(); a.removeFromParent(); a.disconnect(); }
      sounds.length = 0;
    },
  };
}
