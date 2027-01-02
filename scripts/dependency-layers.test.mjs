// The layer check (`npm run layers`) is proved here on throwaway trees: every rule of .dependency-cruiser.cjs must fire on
// a file that breaks it, and stay silent on the imports it allows. Each tree is written under the temporary directory and
// cruised by the same CLI and the same configuration file as the CI step, so a rule removed, emptied, softened or mistyped
// turns a test red. Run by `npm run test:layers` (node:test, no Angular builder: dependency-cruiser runs in Node).
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';

const ROOT = resolve(import.meta.dirname, '..');
const CLI = join(ROOT, 'node_modules/dependency-cruiser/bin/dependency-cruiser.mjs');
const CONFIGURATION = join(ROOT, '.dependency-cruiser.cjs');

const trees = [];

afterEach(() => {
  for (const tree of trees.splice(0)) rmSync(tree, { recursive: true, force: true });
});

function writeTree(files) {
  const tree = mkdtempSync(join(tmpdir(), 'dependency-layers-'));
  trees.push(tree);
  copyFileSync(join(ROOT, 'tsconfig.json'), join(tree, 'tsconfig.json'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(tree, path)), { recursive: true });
    writeFileSync(join(tree, path), content);
  }
  return tree;
}

function cruise(tree, outputType) {
  const run = spawnSync(
    process.execPath,
    [CLI, '--config', CONFIGURATION, '--output-type', outputType, 'src'],
    { cwd: tree, encoding: 'utf8' },
  );
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

function reportOf(files) {
  const run = cruise(writeTree(files), 'json');
  if (run.status !== 0) {
    throw new Error(`dependency-cruiser did not run (status ${run.status}): ${run.stderr}${run.stdout}`);
  }
  return JSON.parse(run.stdout);
}

function violationsOf(files) {
  return reportOf(files)
    .summary.violations.map(({ rule, from, to }) => `${rule.severity} ${rule.name}: ${from} -> ${to}`)
    .sort();
}

const LEAF = 'export const leaf = 1;\n';
const TYPE_ONLY = (path) => `import type { T } from '${path}';\nexport type Copy = T;\n`;
const VALUE = (path, exported = 'copy') => `import { leaf } from '${path}';\nexport const ${exported} = leaf;\n`;
const INTERFACE = 'export interface T {}\n';

const layerCases = [
  {
    name: 'shared imports core, even through a type-only import that TypeScript erases',
    files: {
      'src/app/shared/ui/a.ts': TYPE_ONLY('../../core/error/error'),
      'src/app/core/error/error.ts': INTERFACE,
    },
    violations: ['error shared-imports-only-shared: src/app/shared/ui/a.ts -> src/app/core/error/error.ts'],
  },
  {
    name: 'shared imports a feature',
    files: {
      'src/app/shared/format/a.ts': VALUE('../../features/themes/leaf'),
      'src/app/features/themes/leaf.ts': LEAF,
    },
    violations: [
      'error shared-imports-only-shared: src/app/shared/format/a.ts -> src/app/features/themes/leaf.ts',
    ],
  },
  {
    name: 'shared imports the composition root',
    files: { 'src/app/shared/ui/a.ts': VALUE('../../app.config'), 'src/app/app.config.ts': LEAF },
    violations: ['error shared-imports-only-shared: src/app/shared/ui/a.ts -> src/app/app.config.ts'],
  },
  {
    name: 'shared imports the environment',
    files: {
      'src/app/shared/ui/a.ts': VALUE('../../../environments/environment'),
      'src/environments/environment.ts': LEAF,
    },
    violations: [
      'error shared-imports-only-shared: src/app/shared/ui/a.ts -> src/environments/environment.ts',
    ],
  },
  {
    name: 'shared imports shared',
    files: {
      'src/app/shared/ui/a.ts': VALUE('../format/leaf'),
      'src/app/shared/format/leaf.ts': LEAF,
    },
    violations: [],
  },
  {
    name: 'core imports a feature',
    files: {
      'src/app/core/layout/a.ts': VALUE('../../features/themes/theme.service'),
      'src/app/features/themes/theme.service.ts': LEAF,
    },
    violations: [
      'error core-imports-only-core-shared-and-environments: src/app/core/layout/a.ts -> src/app/features/themes/theme.service.ts',
    ],
  },
  {
    name: 'core imports a feature through a type-only import',
    files: {
      'src/app/core/game-state/a.ts': TYPE_ONLY('../../features/games/game'),
      'src/app/features/games/game.ts': INTERFACE,
    },
    violations: [
      'error core-imports-only-core-shared-and-environments: src/app/core/game-state/a.ts -> src/app/features/games/game.ts',
    ],
  },
  {
    name: 'core imports the composition root',
    files: { 'src/app/core/layout/a.ts': VALUE('../../app.routes'), 'src/app/app.routes.ts': LEAF },
    violations: [
      'error core-imports-only-core-shared-and-environments: src/app/core/layout/a.ts -> src/app/app.routes.ts',
    ],
  },
  {
    name: 'core imports core, shared and the environment',
    files: {
      'src/app/core/authentication/a.ts':
        VALUE('../error/leaf') +
        VALUE('../../shared/format/leaf', 'second') +
        VALUE('../../../environments/environment', 'third'),
      'src/app/core/error/leaf.ts': LEAF,
      'src/app/shared/format/leaf.ts': LEAF,
      'src/environments/environment.ts': LEAF,
    },
    violations: [],
  },
  {
    name: 'a feature imports the service of another feature',
    files: {
      'src/app/features/pilot/a.ts': VALUE('../questions/question.service'),
      'src/app/features/questions/question.service.ts': LEAF,
    },
    violations: [
      'error feature-imports-only-core-shared-and-itself: src/app/features/pilot/a.ts -> src/app/features/questions/question.service.ts',
    ],
  },
  {
    name: 'a feature imports a type of another feature',
    files: {
      'src/app/features/lobby/a.ts': TYPE_ONLY('../games/game'),
      'src/app/features/games/game.ts': INTERFACE,
    },
    violations: [
      'error feature-imports-only-core-shared-and-itself: src/app/features/lobby/a.ts -> src/app/features/games/game.ts',
    ],
  },
  {
    name: 'a feature imports a feature whose name starts with its own',
    files: {
      'src/app/features/game/a.ts': VALUE('../games/leaf'),
      'src/app/features/games/leaf.ts': LEAF,
    },
    violations: [
      'error feature-imports-only-core-shared-and-itself: src/app/features/game/a.ts -> src/app/features/games/leaf.ts',
    ],
  },
  {
    name: 'a feature imports the composition root',
    files: { 'src/app/features/themes/a.ts': VALUE('../../app'), 'src/app/app.ts': LEAF },
    violations: [
      'error feature-imports-only-core-shared-and-itself: src/app/features/themes/a.ts -> src/app/app.ts',
    ],
  },
  {
    name: 'a feature imports the environment',
    files: {
      'src/app/features/themes/a.ts': VALUE('../../../environments/environment'),
      'src/environments/environment.ts': LEAF,
    },
    violations: [
      'error feature-imports-only-core-shared-and-itself: src/app/features/themes/a.ts -> src/environments/environment.ts',
    ],
  },
  {
    name: 'a feature imports itself, core and shared',
    files: {
      'src/app/features/quizzes/a.ts':
        VALUE('./leaf') + VALUE('../../core/toast/leaf', 'second') + VALUE('../../shared/ui/leaf', 'third'),
      'src/app/features/quizzes/leaf.ts': LEAF,
      'src/app/core/toast/leaf.ts': LEAF,
      'src/app/shared/ui/leaf.ts': LEAF,
    },
    violations: [],
  },
  {
    name: 'the environment imports core',
    files: {
      'src/environments/environment.ts': VALUE('../app/core/error/leaf'),
      'src/app/core/error/leaf.ts': LEAF,
    },
    violations: [
      'error environment-imports-only-environments: src/environments/environment.ts -> src/app/core/error/leaf.ts',
    ],
  },
  {
    name: 'the environment imports the composition root',
    files: {
      'src/environments/environment.development.ts': VALUE('../app/app.config'),
      'src/app/app.config.ts': LEAF,
    },
    violations: [
      'error environment-imports-only-environments: src/environments/environment.development.ts -> src/app/app.config.ts',
    ],
  },
  {
    name: 'an environment imports another environment',
    files: {
      'src/environments/environment.development.ts': VALUE('./environment'),
      'src/environments/environment.ts': LEAF,
    },
    violations: [],
  },
  {
    name: 'the composition files import every layer and each other',
    files: {
      'src/main.ts': VALUE('./app/app') + VALUE('./app/app.config', 'second'),
      'src/app/app.ts': VALUE('./core/layout/leaf') + VALUE('./shared/ui/leaf', 'second'),
      'src/app/app.config.ts':
        VALUE('./app.routes') + VALUE('../environments/environment', 'second') + VALUE('./core/error/leaf', 'third'),
      'src/app/app.routes.ts': "export const routes = [() => import('./features/themes/leaf')];\n",
      'src/app/core/layout/leaf.ts': LEAF,
      'src/app/core/error/leaf.ts': LEAF,
      'src/app/shared/ui/leaf.ts': LEAF,
      'src/app/features/themes/leaf.ts': LEAF,
      'src/environments/environment.ts': LEAF,
    },
    violations: [],
  },
  {
    name: 'a production file imports a spec',
    files: { 'src/app/features/themes/a.ts': VALUE('./b.spec'), 'src/app/features/themes/b.spec.ts': LEAF },
    violations: [
      'error production-does-not-import-test: src/app/features/themes/a.ts -> src/app/features/themes/b.spec.ts',
    ],
  },
  {
    name: 'a production file imports test helpers',
    files: {
      'src/app/core/websocket/a.ts': VALUE('./websocket.test-helpers'),
      'src/app/core/websocket/websocket.test-helpers.ts': LEAF,
    },
    violations: [
      'error production-does-not-import-test: src/app/core/websocket/a.ts -> src/app/core/websocket/websocket.test-helpers.ts',
    ],
  },
  {
    name: 'a production file imports a stub',
    files: { 'src/app/shared/ui/icon/a.ts': VALUE('./icon.stub'), 'src/app/shared/ui/icon/icon.stub.ts': LEAF },
    violations: [
      'error production-does-not-import-test: src/app/shared/ui/icon/a.ts -> src/app/shared/ui/icon/icon.stub.ts',
    ],
  },
  {
    name: 'a composition file imports test helpers',
    files: { 'src/app/app.config.ts': VALUE('./app.config.test-helpers'), 'src/app/app.config.test-helpers.ts': LEAF },
    violations: [
      'error production-does-not-import-test: src/app/app.config.ts -> src/app/app.config.test-helpers.ts',
    ],
  },
  {
    name: 'specs, test helpers and stubs cross the layers and import each other',
    files: {
      'src/app/shared/ui/a.spec.ts': VALUE('../../core/error/leaf') + VALUE('./icon.stub', 'second'),
      'src/app/shared/ui/icon.stub.ts': VALUE('../../features/themes/leaf'),
      'src/app/core/error/b.test-helpers.ts': VALUE('../../features/themes/leaf'),
      'src/app/features/pilot/c.spec.ts':
        VALUE('../themes/leaf') + VALUE('../../core/error/b.test-helpers', 'second') + VALUE('../../app.config', 'third'),
      'src/environments/d.spec.ts': VALUE('../app/core/error/leaf'),
      'src/app/core/error/leaf.ts': LEAF,
      'src/app/features/themes/leaf.ts': LEAF,
      'src/app/app.config.ts': LEAF,
    },
    violations: [],
  },
  {
    name: 'a file of a directory that no layer names imports something',
    files: { 'src/app/helpers/a.ts': VALUE('../core/error/leaf'), 'src/app/core/error/leaf.ts': LEAF },
    violations: [
      'error file-outside-every-layer-imports: src/app/helpers/a.ts -> src/app/core/error/leaf.ts',
    ],
  },
  {
    name: 'a file put directly in src/app/features, outside any feature, imports something',
    files: { 'src/app/features/a.ts': VALUE('../shared/ui/leaf'), 'src/app/shared/ui/leaf.ts': LEAF },
    violations: [
      'error file-outside-every-layer-imports: src/app/features/a.ts -> src/app/shared/ui/leaf.ts',
    ],
  },
  {
    name: 'a file of src/app named like a composition file imports something',
    files: { 'src/app/app.helpers.ts': VALUE('./core/error/leaf'), 'src/app/core/error/leaf.ts': LEAF },
    violations: [
      'error file-outside-every-layer-imports: src/app/app.helpers.ts -> src/app/core/error/leaf.ts',
    ],
  },
  {
    name: 'the composition imports a file of a directory that no layer names',
    files: { 'src/app/app.ts': VALUE('./helpers/leaf'), 'src/app/helpers/leaf.ts': LEAF },
    violations: [
      'error import-of-a-file-outside-every-layer: src/app/app.ts -> src/app/helpers/leaf.ts',
    ],
  },
  {
    name: 'a feature imports a file outside src that re-exports the service of another feature',
    files: {
      'bridge.ts': "export { leaf } from './src/app/features/quizzes/quiz.service';\n",
      'src/app/features/pilot/a.ts': VALUE('../../../../bridge'),
      'src/app/features/quizzes/quiz.service.ts': LEAF,
    },
    violations: ['error production-imports-only-src-and-packages: src/app/features/pilot/a.ts -> bridge.ts'],
  },
  {
    name: 'the application configuration reads the version of package.json',
    files: {
      'package.json': '{ "version": "0.1.0" }\n',
      'src/app/app.config.ts': "import { version } from '../../package.json';\nexport const appVersion = version;\n",
    },
    violations: [],
  },
  {
    name: 'a production file imports another JSON file outside src',
    files: {
      'angular.json': '{ "version": 1 }\n',
      'src/app/app.config.ts': "import { version } from '../../angular.json';\nexport const appVersion = version;\n",
    },
    violations: ['error production-imports-only-src-and-packages: src/app/app.config.ts -> angular.json'],
  },
  {
    name: 'a spec imports a file outside src',
    files: { 'scripts/helper.ts': LEAF, 'src/app/features/pilot/a.spec.ts': VALUE('../../../../scripts/helper') },
    violations: [],
  },
  {
    name: 'a spec reads a stylesheet',
    files: {
      'src/styles.spec.ts': "import globalStyles from './styles.scss' with { loader: 'text' };\nexport const css = globalStyles;\n",
      'src/styles.scss': 'body { margin: 0; }\n',
    },
    violations: [],
  },
  {
    name: 'an abstract class and its browser implementation import each other',
    files: {
      'src/app/core/clock/clock.ts':
        "import { BrowserClock } from './browser-clock';\nexport abstract class Clock {}\nexport const implementation = () => BrowserClock;\n",
      'src/app/core/clock/browser-clock.ts': "import { Clock } from './clock';\nexport class BrowserClock extends Clock {}\n",
    },
    violations: ['error no-circular: src/app/core/clock/browser-clock.ts -> src/app/core/clock/clock.ts'],
  },
  {
    name: 'two files import each other, one of them only through a type',
    files: {
      'src/app/shared/ui/a.ts': "import type { T } from './b';\nexport const leaf = 1;\nexport type U = T;\n",
      'src/app/shared/ui/b.ts': VALUE('./a') + 'export type T = 1;\n',
    },
    violations: ['error no-circular: src/app/shared/ui/a.ts -> src/app/shared/ui/b.ts'],
  },
  {
    name: 'two specs import each other',
    files: {
      'src/app/features/themes/a.spec.ts': VALUE('./b.spec') + LEAF,
      'src/app/features/themes/b.spec.ts': VALUE('./a.spec') + LEAF,
    },
    violations: ['error no-circular: src/app/features/themes/a.spec.ts -> src/app/features/themes/b.spec.ts'],
  },
  {
    name: 'a file imports a file that does not exist',
    files: { 'src/app/features/themes/a.ts': VALUE('./does-not-exist') },
    violations: ['error not-to-unresolvable: src/app/features/themes/a.ts -> ./does-not-exist'],
  },
  {
    name: 'a spec imports a package that is not installed',
    files: { 'src/app/core/error/a.spec.ts': VALUE('not-installed-package') },
    violations: ['error not-to-unresolvable: src/app/core/error/a.spec.ts -> not-installed-package'],
  },
  {
    name: 'a file imports a package and a subpath that only its exports map reaches, as @angular/common/http',
    files: {
      'node_modules/@scope/framework/package.json': JSON.stringify({
        name: '@scope/framework',
        module: './fesm/framework.mjs',
        exports: {
          '.': { types: './types/framework.d.ts', default: './fesm/framework.mjs' },
          './http': { types: './types/http.d.ts', default: './fesm/http.mjs' },
        },
      }),
      'node_modules/@scope/framework/fesm/framework.mjs': LEAF,
      'node_modules/@scope/framework/fesm/http.mjs': LEAF,
      'src/app/core/hub/a.ts': VALUE('@scope/framework') + VALUE('@scope/framework/http', 'second'),
    },
    violations: [],
  },
  {
    name: 'a file imports a package whose exports map nests `default` under `import`',
    files: {
      'node_modules/nested-package/package.json': JSON.stringify({
        name: 'nested-package',
        exports: { '.': { import: { types: './dist/entry.d.mts', default: './dist/entry.mjs' } } },
      }),
      'node_modules/nested-package/dist/entry.mjs': LEAF,
      'src/app/core/hub/a.ts': VALUE('nested-package'),
    },
    violations: [],
  },
];

describe('the layers of src/app', () => {
  for (const { name, files, violations } of layerCases) {
    it(name, () => {
      assert.deepEqual(violationsOf(files), violations);
    });
  }

  it('has no rule that no case above fires', () => {
    const rules = reportOf({ 'src/app/core/leaf.ts': LEAF }).summary.ruleSetUsed.forbidden.map(({ name }) => name);
    const fired = new Set(
      layerCases.flatMap(({ violations }) => violations.map((violation) => violation.replace(/^error ([^:]+):.*$/, '$1'))),
    );
    assert.ok(rules.length > 0);
    assert.deepEqual(rules.filter((name) => !fired.has(name)), []);
  });
});

// The script `layers` of package.json, run in a tree that holds a copy of the configuration and of its known violations.
function runLayersScript(files, knownFiles = files) {
  const script = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts.layers ?? '';
  const [command, ...options] = script.split(/\s+/);
  assert.equal(command, 'depcruise');
  const known = cruise(writeTree(knownFiles), 'baseline');
  const tree = writeTree(files);
  copyFileSync(CONFIGURATION, join(tree, '.dependency-cruiser.cjs'));
  writeFileSync(join(tree, '.dependency-cruiser-known-violations.json'), known.stdout);
  const run = spawnSync(process.execPath, [CLI, ...options], { cwd: tree, encoding: 'utf8' });
  return { status: run.status, output: run.stdout + run.stderr };
}

const KNOWN = {
  'src/app/features/pilot/a.ts': VALUE('../questions/leaf'),
  'src/app/features/questions/leaf.ts': LEAF,
};

describe('the known violations', () => {
  it('lets the command succeed when every violation is known', () => {
    assert.equal(runLayersScript(KNOWN).status, 0);
  });

  it('fails the command on a new violation, and names it alone', () => {
    const run = runLayersScript({ ...KNOWN, 'src/app/features/lobby/b.ts': VALUE('../questions/leaf') }, KNOWN);
    assert.notEqual(run.status, 0);
    assert.match(run.output, /src\/app\/features\/lobby\/b\.ts/);
    assert.doesNotMatch(run.output, /src\/app\/features\/pilot\/a\.ts/);
  });

  it('fails the command when a known violation is gone, until the baseline shrinks', () => {
    const run = runLayersScript({ ...KNOWN, 'src/app/features/pilot/a.ts': LEAF }, KNOWN);
    assert.notEqual(run.status, 0);
    assert.match(run.output, /1 stale known violations in the baseline/);
  });

  it('lets the command succeed on a tree without violation and an empty baseline', () => {
    assert.equal(runLayersScript({ 'src/app/features/pilot/a.ts': LEAF }).status, 0);
  });
});

describe('where the check and its proof run', () => {
  for (const command of ['npm run layers', 'npm run test:layers']) {
    it(`is a step of the CI that runs only \`${command}\`, before the tests`, () => {
      const steps = readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8')
        .split(/\n\s*- name:/)
        .map((step) => step.split('\n').map((line) => line.trim()).filter((line) => line !== ''));
      const position = steps.findIndex((lines) => lines.includes(`run: ${command}`));
      assert.notEqual(position, -1);
      assert.equal(steps[position].length, 2);
      assert.ok(position < steps.findIndex((lines) => lines.includes('run: npm test -- --no-watch --coverage')));
    });
  }
});
