// Puzzle for room 001. Every room can have one of these; it's optional.
// `kit` is the toolbox from src/core/game.js (createKit).
//
// This first "puzzle" is just a demo: knock on the locked door three times and it opens.
// Delete this file and the door simply starts unlocked.

export default function setup(kit) {
  kit.lockDoor();
  kit.hint('Knock three times');

  let knocks = 0;
  kit.onKnock(() => {
    knocks++;
    if (knocks === 3) {
      kit.hint('Step through when you are ready');
      setTimeout(() => kit.openDoor(), 400);
    }
  });

  // Examples for later rooms:
  // kit.onClick('crystal_red', () => { ... });   // a named object from Blender
  // kit.play('drawer_open');                      // an Action from Blender
  // kit.onUpdate((dt) => { ... });                // something every frame
}
