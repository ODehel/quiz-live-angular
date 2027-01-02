// Layers of src/app (decision #290). Run by `npm run layers` and by the CI.
// scripts/dependency-layers.test.mjs proves that every rule below fires, and stays silent on what it allows.
// The composition: bootstrap, root component, providers and routes. It may import every layer; only it imports itself.
const COMPOSITION = '^src/(main|app/app(\\.config|\\.routes)?)\\.ts$';
const CORE = '^src/app/core/';
const SHARED = '^src/app/shared/';
const FEATURES = '^src/app/features/[^/]+/';
const ENVIRONMENTS = '^src/environments/';
const TESTS = '\\.(spec|test-helpers|stub)\\.ts$';
// The stylesheets, which specs read as text.
const STYLESHEETS = '\\.scss$';
// Every file of src belongs to one of these; a directory added under src/app is outside all of them until it is named here.
const LAYERS = [COMPOSITION, CORE, SHARED, FEATURES, ENVIRONMENTS, TESTS, STYLESHEETS];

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
    // A file outside src escapes every layer: through it, a feature could reach another one unseen. Packages stay allowed,
    // and so does package.json, which carries the version the app shows and, being JSON, re-exports nothing.
    rule('production-imports-only-src-and-packages', production('^src/'), {
      pathNot: ['^src/', '(^|/)node_modules/', '^package\\.json$'],
      couldNotResolve: false,
    }),
    rule('file-outside-every-layer-imports', { path: '^src/', pathNot: LAYERS }, {}),
    rule('import-of-a-file-outside-every-layer', { path: '^src/' }, { path: '^src/', pathNot: LAYERS }),
    rule('no-circular', {}, { circular: true }),
    rule('not-to-unresolvable', {}, { couldNotResolve: true }),
  ],
  options: {
    // A known violation that no longer occurs fails the check: the session that removes it shrinks the baseline
    // (`npx depcruise --config .dependency-cruiser.cjs --output-type baseline src > .dependency-cruiser-known-violations.json`),
    // so that the violation cannot come back unseen.
    baseline: { staleEntriesSeverity: 'error' },
    doNotFollow: { path: 'node_modules' },
    // Without it, an `import type` is dropped before the check and a layer can be crossed through a type unseen.
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    // dependency-cruiser ignores the `exports` map of a package unless told to, and the Angular packages have no `main`.
    // `import` (and `default`, which always applies) lead to the code the browser bundle runs; `types` is left out.
    enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['import'] },
  },
};
