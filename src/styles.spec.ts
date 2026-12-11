import globalStyles from './styles.scss' with { loader: 'text' };

type Declarations = Record<string, string>;

function rulesFor(sheet: string, className: string): Record<string, Declarations> {
  const rules: Record<string, Declarations> = {};
  const withoutComments = sheet.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, selectorList, body] of withoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const declarations = parseDeclarations(body);
    for (const selector of selectorList.split(',').map((item) => item.trim())) {
      if (selector.startsWith(className)) {
        rules[selector] = { ...rules[selector], ...declarations };
      }
    }
  }
  return rules;
}

function parseDeclarations(body: string): Declarations {
  const declarations: Declarations = {};
  for (const line of body.split(';')) {
    const colon = line.indexOf(':');
    if (colon > 0) {
      declarations[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
    }
  }
  return declarations;
}

describe('global styles: the secondary button (design system § 8, Default variant)', () => {
  const secondary = rulesFor(globalStyles, '.btn-secondary');

  it('gives the secondary button its resting appearance (BS-2)', () => {
    expect(secondary['.btn-secondary']).toEqual({
      padding: '10px 18px',
      background: 'var(--bg-surface-2)',
      border: '1px solid var(--border-default)',
      'border-radius': '8px',
      color: 'var(--text-primary)',
      'font-family': 'var(--font-ui)',
      'font-size': '14px',
      'font-weight': '500',
      cursor: 'pointer',
      transition: 'all 0.15s ease',
    });
  });

  it('lightens an enabled secondary button on hover, never a disabled one (BS-3)', () => {
    expect(secondary['.btn-secondary:hover:not(:disabled)']).toEqual({
      background: 'var(--bg-surface-3)',
      'border-color': 'var(--border-strong)',
    });
  });

  it('dims a disabled secondary button like the primary one (BS-4)', () => {
    expect(secondary['.btn-secondary:disabled']).toEqual({
      opacity: '0.35',
      cursor: 'not-allowed',
    });
  });
});
