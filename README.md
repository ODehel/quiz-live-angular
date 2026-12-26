# QuizLiveAngular

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.1.4.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

The browser only talks to `ng serve`, whose proxy (`proxy.conf.json`) relays `/api`, `/uploads` and `/ws` to the hub over TLS on
`https://localhost:3000`. The proxy accepts the self-signed certificate of the hub: there is no exception to add in the browser.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

The end-to-end tests ([Playwright](https://playwright.dev/), `e2e/`) play a game in Chromium against a real hub
([quiz-live-server](https://github.com/ODehel/quiz-live-server)) and fake WebSocket buzzers. The CI runs them in the `e2e` job.
To run them locally:

1. Start the hub (Node 26) with `node scripts/e2e-hub.mjs start`. The script seeds a throwaway database and starts the hub of the
   folder `E2E_HUB_DIR` (default `quiz-live-server`, the hub cloned in the root of this repository) on port 3000, with the accounts,
   secret and limits of the tests; its log and database are in `e2e-hub/`. The tests call the same script to stop the hub without
   a word and start it again (`crash`, `restart`).
2. Install Chromium once (`npx playwright install chromium`), or point `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to an installed
   Chrome or Chromium.
3. Run `npm run e2e`. Playwright starts `ng serve` on port 4200, or reuses the one already running.

Each scenario deletes its game at the end, even when it fails. A run stopped midway can leave its game in progress, and
the hub refuses a new game while one is active: restart the hub on a new database (stop it with `node scripts/e2e-hub.mjs crash`, delete `e2e-hub/`, then `start`).

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
