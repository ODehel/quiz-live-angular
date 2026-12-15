const sources = Object.entries(
  import.meta.glob('/src/**/*.ts', { query: '?raw', import: 'default', eager: true }),
)
  .map(([path, source]) => [path.replace('/src/app/', ''), source as string] as const)
  .filter(([path]) => !path.endsWith('.spec.ts') && !path.startsWith('core/toast/'));

describe('the toast duration', () => {
  it('reads the application sources to check', () => {
    expect(sources.length).toBeGreaterThan(50);
  });

  it('is written once, in core/toast', () => {
    const redefined = sources
      .filter(([, source]) => /\bTOAST_DURATION\s*=/.test(source))
      .map(([path]) => path);

    expect(redefined).toEqual([]);
  });

  it('is never written as a numeric literal at a call site', () => {
    const literal = sources
      .filter(([, source]) => /\bduration\s*:\s*\d/.test(source))
      .map(([path]) => path);

    expect(literal).toEqual([]);
  });
});
