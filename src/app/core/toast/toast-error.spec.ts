const sources = Object.entries(
  import.meta.glob('/src/**/*.ts', { query: '?raw', import: 'default', eager: true }),
)
  .map(([path, source]) => [path.replace('/src/app/', ''), source as string] as const)
  .filter(([path]) => !path.endsWith('.spec.ts') && !path.startsWith('core/toast/'));

describe('the error toast', () => {
  it('reads the application sources to check', () => {
    expect(sources.length).toBeGreaterThan(50);
  });

  it('is built once, by ToastService.error, never by hand at a call site', () => {
    const byHand = sources
      .filter(([, source]) => /\btype\s*:\s*['"`]error['"`]/.test(source))
      .map(([path]) => path);

    expect(byHand).toEqual([]);
  });
});
