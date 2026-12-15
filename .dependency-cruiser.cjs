// Layers of src/app (decision #290). Run by `npm run layers` and by the CI.
// scripts/dependency-layers.test.mjs proves that every rule below fires, and stays silent on what it allows.
const SHARED = '^src/app/shared/';

const rule = (name, from, to) => ({ name, severity: 'error', from, to });

module.exports = {
  forbidden: [
    rule('shared-imports-only-shared', { path: SHARED }, { path: '^src/', pathNot: SHARED }),
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    // Without it, an `import type` is dropped before the check and a layer can be crossed through a type unseen.
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
  },
};
