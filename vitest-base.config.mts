import { defineConfig } from 'vitest/config';

// Vitest returns every stylesheet as an empty string by default. The style specs read the
// component stylesheets as text (import.meta.glob with ?raw), so these must keep their content.
export default defineConfig({
  test: {
    css: { include: [/\/src\/app\/.*\.scss/] },
  },
});
