// Writes assets/teamsim/manifest.json: which team commit the simulator was built from.
import fs from 'node:fs';
const [infoFile, out, commit, date, message, dirty, pedro, revhub, valleyLib] = process.argv.slice(2);
const info = JSON.parse(fs.readFileSync(infoFile, 'utf8'));
const manifest = {
  team: { repo: 'ValleyX/FtcRobotController', module: process.env.TEAM_MODULE || 'Team2844_Season2026', commit, date, message, uncommitted: dirty === 'dirty' },
  libraries: { pedroCore: pedro, pedroRevhub: revhub, valleyLib },
  builtAt: new Date().toISOString(),
  opModes: info.opModes.map(({ fqcn, name, group }) => ({ fqcn, name, group })),
  fsm: info.fsm ? { ...info.fsm, states: info.fsmStates, runnable: info.fsmRunnable } : null,
  autoRoute: info.hasAutoRoute,
  detection: info.hasDetection,
  camera: info.camera,
  cameras: info.cameras,
  warnings: info.warnings,
};
fs.writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`);
