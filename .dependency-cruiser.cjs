// Layers of src/app (decision #290). Run by `npm run layers` and by the CI.
// scripts/dependency-layers.test.mjs proves that every rule below fires, and stays silent on what it allows.
const CORE = '^src/app/core/';
const SHARED = '^src/app/shared/';
const ENVIRONMENTS = '^src/environments/';
const TESTS = '\\.(spec|test-helpers|stub)\\.ts$';

// The layers bind the production files only: specs, test helpers and stubs wire real services across them.
const production = (path) => ({ path, pathNot: TESTS });

const rule = (name, from, to) => ({ name, severity: 'error', from, to });

module.exports = {
  forbidden: [
    rule('shared-imports-only-shared', production(SHARED), { path: '^src/', pathNot: SHARED }),
    rule('core-imports-only-core-shared-and-environments', production(CORE), { path: '^src/', pathNot: [CORE, SHARED, ENVIRONMENTS] }),
    rule('feature-imports-only-core-shared-and-itself', production('^src/app/features/([^/]+)/'), { path: '^src/', pathNot: [CORE, SHARED, '^src/app/features/$1/'] }),
    rule('environment-imports-only-environments', production(ENVIRONMENTS), { path: '^src/', pathNot: ENVIRONMENTS }),
    rule('production-does-not-import-test', production('^src/'), { path: TESTS }),
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    // Without it, an `import type` is dropped before the check and a layer can be crossed through a type unseen.
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
  },
};
