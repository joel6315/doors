import * as THREE from 'three';

/**
 * A small black sphere around the player's head. Fading its opacity
 * fades the whole view to black, in VR as well as on desktop.
 */
export function createFader(camera) {
  const material = new THREE.MeshBasicMaterial({
    color: 0x000000, side: THREE.BackSide, transparent: true, opacity: 1,
    depthTest: false, depthWrite: false,
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), material);
  sphere.renderOrder = 9999;
  sphere.frustumCulled = false;
  camera.add(sphere);

  let from = 1, to = 1, duration = 0, elapsed = 0, resolve = null;

  return {
    get opacity() { return material.opacity; },
    /** Fade to a given opacity (1 = black, 0 = clear) over `seconds`. Returns a promise. */
    fadeTo(target, seconds = 0.8) {
      resolve?.();
      from = material.opacity; to = target; duration = Math.max(seconds, 0.0001); elapsed = 0;
      sphere.visible = true;
      return new Promise((r) => { resolve = r; });
    },
    update(dt) {
      if (!resolve) return;
      elapsed += dt;
      const k = Math.min(elapsed / duration, 1);
      material.opacity = from + (to - from) * k * k * (3 - 2 * k);
      if (k >= 1) {
        sphere.visible = material.opacity > 0.001;
        const r = resolve; resolve = null; r();
      }
    },
  };
}
