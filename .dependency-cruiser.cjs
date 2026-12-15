// Layers of src/app (decision #290). Run by `npm run layers` and by the CI.
// scripts/dependency-layers.test.mjs proves that every rule below fires, and stays silent on what it allows.
const CORE = '^src/app/core/';
const SHARED = '^src/app/shared/';
const ENVIRONMENTS = '^src/environments/';

const rule = (name, from, to) => ({ name, severity: 'error', from, to });

module.exports = {
  forbidden: [
    rule('shared-imports-only-shared', { path: SHARED }, { path: '^src/', pathNot: SHARED }),
    rule('core-imports-only-core-shared-and-environments', { path: CORE }, { path: '^src/', pathNot: [CORE, SHARED, ENVIRONMENTS] }),
    rule('feature-imports-only-core-shared-and-itself', { path: '^src/app/features/([^/]+)/' }, { path: '^src/', pathNot: [CORE, SHARED, '^src/app/features/$1/'] }),
    rule('environment-imports-only-environments', { path: ENVIRONMENTS }, { path: '^src/', pathNot: ENVIRONMENTS }),
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    // Without it, an `import type` is dropped before the check and a layer can be crossed through a type unseen.
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
  },
};
