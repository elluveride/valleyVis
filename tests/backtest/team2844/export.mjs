// Writes the presets' Java (both layouts) into <out>/flat and <out>/team, by package.
import { mkdir, writeFile } from 'node:fs/promises';
import { generateJava } from '../../../src/codegen.js';
import { DEFAULT_COMMANDS, DEFAULT_SETTINGS, emptyProject } from '../../../src/defaults.js';
import { PRESETS } from '../../../src/presets.js';
import { resolveProject } from '../../../src/resolve.js';
import { normalizeProject } from '../../../src/schema.js';

const out = process.argv[2];
const put = async (root, src) => {
  const pkg = src.match(/^package ([\w.]+);/m)[1];
  const cls = src.match(/public (?:abstract |final )?class (\w+)/)[1];
  const dir = `${out}/${root}/${pkg.replace(/\./g, '/')}`;
  await mkdir(dir, { recursive: true });
  await writeFile(`${dir}/${cls}.java`, src);
};
// every command in the library, so the whole library is compile-checked too
const every = () => {
  const p = emptyProject();
  p.name = 'Every Command'; p.className = 'EveryCommandRoutine'; p.opModeName = 'Every Command';
  p.steps = DEFAULT_COMMANDS.map((c, i) => ({ id: `c${i}`, type: 'action', label: c.name, cmds: [{ lib: c.id, params: {} }], timeout: 1 }));
  return p;
};
for (const preset of [...PRESETS, { id: 'every', make: every }]) {
  const p = normalizeProject(preset.make());
  const j = generateJava(p, DEFAULT_SETTINGS, resolveProject(p, DEFAULT_SETTINGS, 'blue'));
  if (j.warnings.length) console.log(preset.id, 'warnings:', j.warnings);
  for (const root of ['flat', 'team']) {
    await put(root, j.blueOpMode);
    await put(root, j.redOpMode);
  }
  await put('flat', j.routineClass);
  await put('team', j.geometryClass);
  await put('team', j.teamRoutineClass);
}
console.log('exported', PRESETS.length, 'presets and every library command');
