// Quick check that the compiled simulator loads and runs.
import { pathToFileURL } from 'node:url';
const sim = await import(pathToFileURL(process.argv[2]).href);
const info = JSON.parse(sim.info());
if (!info.ok) { console.error('info() failed:', info.error); process.exit(1); }
console.log(`smoke: ${info.opModes.length} OpModes, robot ${info.robot.length} x ${info.robot.width} in, ${info.obstacles.collisions.length} obstacles`);
const t0 = performance.now();
const run = JSON.parse(sim.simulate(JSON.stringify({ mode: info.fsm.available ? 'fsm' : 'opmode', opMode: info.opModes[0]?.fqcn, start: { x: 100, y: 120, h: 0 }, seconds: 3, balls: [{ type: 1, x: 120, y: 120 }] })));
if (!run.ok) { console.error('simulate() failed:', run.error); process.exit(1); }
console.log(`smoke: 3 s simulated in ${(performance.now() - t0).toFixed(0)} ms, ${run.frames.length} frames, ${run.events.length} events${run.crash ? `, crash: ${run.crash.split('\n')[0]}` : ''}`);
