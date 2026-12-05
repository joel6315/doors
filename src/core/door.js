import * as THREE from 'three';

const OPEN_ANGLE = Math.PI / 2;   // swings 90 degrees out into the dark chamber
const OPEN_TIME = 1.6;            // seconds

/**
 * The door leaf. States: 'locked' -> 'closed' -> 'opening' -> 'open'.
 * Rotates around its own origin, which the Blender template puts on the hinge side.
 */
export function createDoor(mesh, { locked = false } = {}) {
  const baseY = mesh.rotation.y;
  let state = locked ? 'locked' : 'closed';
  let t = 0, rattle = 0;

  return {
    mesh,
    get state() { return state; },
    lock() { if (state === 'closed') state = 'locked'; },
    unlock() { if (state === 'locked') state = 'closed'; },
    open() {
      if (state === 'locked') state = 'closed';
      if (state === 'closed') { state = 'opening'; t = 0; }
    },
    rattle() { rattle = 0.35; },
    update(dt) {
      let angle = state === 'open' ? OPEN_ANGLE : 0;
      if (state === 'opening') {
        t = Math.min(t + dt / OPEN_TIME, 1);
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; // ease in-out
        angle = e * OPEN_ANGLE;
        if (t >= 1) state = 'open';
      }
      if (rattle > 0) {
        rattle = Math.max(rattle - dt, 0);
        angle += Math.sin(rattle * 90) * 0.02 * (rattle / 0.35);
      }
      mesh.rotation.y = baseY + angle;
    },
  };
}

/**
 * An invisible, clickable box filling the doorway, so the player can click
 * "into the darkness" once the door is open.
 */
export function createDoorwayHitbox(room) {
  const anchor = room.doorAnchor;
  if (!anchor || !room.door) return null;
  // measure the door leaf in the anchor's local space
  const box = new THREE.Box3();
  const inv = anchor.matrixWorld.clone().invert();
  room.door.geometry.computeBoundingBox();
  box.copy(room.door.geometry.boundingBox).applyMatrix4(room.door.matrixWorld).applyMatrix4(inv);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(size.x, size.y, 0.6),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.set(centre.x, centre.y, centre.z - 0.4); // just beyond the doorway, inside the chamber
  hitbox.name = 'doorway_hitbox';
  anchor.add(hitbox);
  return hitbox;
}
