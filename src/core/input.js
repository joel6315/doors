import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';

/**
 * Pointing and clicking, the same way on desktop and in VR:
 * - Desktop: drag to look around, click to interact.
 * - VR: point a controller (or your hand) and press the trigger (or pinch).
 *
 * Anything registered with `addInteractable(object, onSelect)` can be clicked.
 */
export function createInput({ renderer, scene, rig, camera }) {
  const raycaster = new THREE.Raycaster();
  const interactables = new Map(); // object -> onSelect(hit)
  const canvas = renderer.domElement;

  function hitTest(origin, direction) {
    raycaster.set(origin, direction);
    raycaster.far = 20;
    const hits = raycaster.intersectObjects([...interactables.keys()], true);
    if (!hits.length) return null;
    // walk up to the object that was registered
    let o = hits[0].object;
    while (o && !interactables.has(o)) o = o.parent;
    return o ? { object: o, hit: hits[0] } : null;
  }
  function select(result, source) {
    if (!result) return false;
    interactables.get(result.object)?.({ ...result.hit, source });
    return true;
  }

  // ---------- Desktop: drag to look, click to select ----------
  let yaw = 0, pitch = 0, dragging = false, moved = 0, lastX = 0, lastY = 0;
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragging) {
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      moved += Math.abs(dx) + Math.abs(dy);
      yaw += dx * 0.004; pitch += dy * 0.004;
      pitch = Math.max(-1.4, Math.min(1.4, pitch));
      lastX = e.clientX; lastY = e.clientY;
    }
    // hover cursor
    const r = pointerRay(e);
    canvas.style.cursor = hitTest(r.origin, r.direction) ? 'pointer' : (dragging ? 'grabbing' : 'grab');
  });
  canvas.addEventListener('pointerup', (e) => {
    dragging = false;
    if (moved < 6) { const r = pointerRay(e); select(hitTest(r.origin, r.direction), 'mouse'); }
  });
  function pointerRay(e) {
    const ndc = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return { origin: raycaster.ray.origin.clone(), direction: raycaster.ray.direction.clone() };
  }

  // ---------- VR: controllers and hands ----------
  const controllerModels = new XRControllerModelFactory();
  const handModels = new XRHandModelFactory();
  const rays = [];
  for (let i = 0; i < 2; i++) {
    const controller = renderer.xr.getController(i); // target ray (pointing direction)
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }),
    );
    line.scale.z = 3;
    controller.add(line);
    controller.addEventListener('connected', (e) => { controller.userData.inputSource = e.data; line.visible = true; });
    controller.addEventListener('disconnected', () => { line.visible = false; });
    controller.addEventListener('select', () => {
      const { origin, direction } = controllerRay(controller);
      if (select(hitTest(origin, direction), 'vr')) pulse(controller, 0.4, 40);
    });
    rig.add(controller);

    const grip = renderer.xr.getControllerGrip(i);
    grip.add(controllerModels.createControllerModel(grip));
    rig.add(grip);

    const hand = renderer.xr.getHand(i);
    hand.add(handModels.createHandModel(hand, 'mesh'));
    rig.add(hand);

    rays.push({ controller, line });
  }
  const tmpQ = new THREE.Quaternion();
  function controllerRay(controller) {
    const origin = new THREE.Vector3().setFromMatrixPosition(controller.matrixWorld);
    const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(controller.getWorldQuaternion(tmpQ));
    return { origin, direction };
  }
  function pulse(controller, intensity, ms) {
    controller.userData.inputSource?.gamepad?.hapticActuators?.[0]?.pulse?.(intensity, ms);
  }

  return {
    addInteractable(object, onSelect) { interactables.set(object, onSelect); },
    removeInteractable(object) { interactables.delete(object); },
    clearInteractables() { interactables.clear(); },
    /** Desktop: point the view in a direction (radians, 0 = looking along -Z). */
    resetLook(newYaw = 0) { yaw = newYaw; pitch = 0; },
    update() {
      if (!renderer.xr.isPresenting) {
        camera.rotation.set(-pitch, -yaw, 0, 'YXZ');
        return;
      }
      // shorten the VR pointer lines to whatever they hit
      for (const { controller, line } of rays) {
        if (!line.visible) continue;
        const { origin, direction } = controllerRay(controller);
        const r = hitTest(origin, direction);
        line.scale.z = r ? r.hit.distance : 3;
        line.material.color.set(r ? 0x88ccff : 0xffffff);
      }
    },
  };
}
