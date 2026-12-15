// Help overlay: what the mouse and keyboard do.

import { h } from '../util.js';

const SECTIONS = [
  ['On the field', [
    ['Drag ●', 'Move a path end, a joint or the start pose'],
    ['Drag ■', 'Move a curve control point'],
    ['Drag the round knob', 'Aim a heading (snaps to 5°)'],
    ['Drag ◆', 'Slide a marker along its path'],
    ['Double-click a selected path', 'Add a control point there (a line becomes a curve)'],
    ['Right-click ■ or ◆', 'Remove that control point or marker'],
    ['Hold Shift while dragging', 'No snapping: 0.01 in and 0.1° steps'],
    ['Click empty field', 'Deselect'],
    ['Ruler button, then drag', 'Measure a distance and direction'],
    ['Click the park route', 'Edit where the robot parks: drag the pose, its knob, or a corridor corner'],
    ['Pickup step selected', 'Drag the ● ball to try other spots and the ■ corners to change the search area; right-click removes one'],
    ['Camera button', 'Show what the HuskyLens can see from the robot at the playhead'],
    ['Auto route step selected', 'Drag the ● target; the route is the team code\'s own autoRoute() around the hives and flowers'],
    ['Sim tab: + Pollen / + Our nectar / + Their nectar', 'Click the field to drop balls; drag one to move it, right-click to remove it'],
    ['Sim tab: drag the start robot', 'Move where the state machine starts; drag its knob to aim it'],
  ]],
  ['Keyboard', [
    ['Space', 'Play / pause'],
    ['← →', 'Step the playhead 0.1 s (Shift: 1 s)'],
    ['Ctrl/⌘ + Z', 'Undo'],
    ['Ctrl/⌘ + Shift + Z or Ctrl + Y', 'Redo'],
    ['Delete', 'Delete the selected step or zone'],
    ['Esc', 'Cancel a drawing, close a dialog, deselect'],
    ['Enter', 'Finish a polygon zone'],
    ['?', 'Open this help'],
  ]],
  ['Typing values', [
    ['144-L/2', 'Coordinate fields take maths. L and W are the robot length and width; add your own names in Settings → Constants.'],
    ['Blue frame', 'Everything is entered for blue, like f.of(x, y, heading) in the team code. The Red toggle previews the mirrored version.'],
  ]],
  ['Good to know', [
    ['Routines', 'Every routine is saved in this browser as you edit. Use Share for a link, or save a file to keep in the repo.'],
    ['Problems tab', 'Lists anything that would crash on the robot, hit a keep-out zone, or run past the timeout.'],
    ['Timing', 'Times are estimates. Tune Settings → Motion against a stopwatch.'],
    ['Sim tab', 'Runs the team\'s real code (DetectionFactory or any @Autonomous OpMode, compiled from ValleyX/FtcRobotController) on a simulated field with the balls you placed. The webcam, intake and shooter are simulated; odometry is perfect. Scrub the timeline to see states, what the camera tracked, pickups and shots.'],
    ['Pickups', 'A pickup finds a ball with the HuskyLens: it looks, turns toward the search area if nothing is in view, then drives at the ball. Practice spots are only for the preview. Check the camera numbers with the HuskyLensCheck OpMode (Export → Vision setup) before trusting it.'],
  ]],
];

export function createHelp(overlay) {
  const modal = h('div.modal.help', { role: 'dialog', 'aria-label': 'Help' }, [
    h('header', {}, [h('h2', { text: 'How to use ValleyVis' }), h('button', { text: 'Close', onclick: () => close() })]),
    h('div.content', {}, SECTIONS.map(([title, rows]) => h('section', {}, [
      h('h3', { text: title }),
      h('dl.keys', {}, rows.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })])),
    ]))),
  ]);
  overlay.append(modal);
  overlay.addEventListener('pointerdown', (e) => { if (e.target === overlay) close(); });
  function open() { overlay.hidden = false; }
  function close() { overlay.hidden = true; }
  return { open, close, isOpen: () => !overlay.hidden };
}
