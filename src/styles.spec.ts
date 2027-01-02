import globalStyles from './styles.scss' with { loader: 'text' };

const screenSheets = Object.entries(
  import.meta.glob('/src/app/**/*.scss', { query: '?raw', import: 'default', eager: true }),
).map(([path, sheet]) => [path.replace('/src/app/', ''), sheet] as const);

type Declarations = Record<string, string>;

function rulesFor(sheet: string, className: string): Record<string, Declarations> {
  const rules: Record<string, Declarations> = {};
  for (const [, selectorList, body] of withoutComments(sheet).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const declarations = parseDeclarations(body);
    for (const selector of selectorList.split(',').map((item) => item.trim())) {
      if (selector.includes(className)) {
        rules[selector] = { ...rules[selector], ...declarations };
      }
    }
  }
  return rules;
}

function mentionsOf(sheet: string, className: string): number {
  return withoutComments(sheet).split(className).length - 1;
}

function withoutComments(sheet: string): string {
  let kept = '';
  let index = 0;
  while (index < sheet.length) {
    if (sheet.startsWith('/*', index)) {
      index = positionOf(sheet, '*/', index + 2) + 2;
    } else if (sheet.startsWith('//', index)) {
      index = positionOf(sheet, '\n', index);
    } else {
      const end = endOfVerbatim(sheet, index);
      kept += sheet.slice(index, end);
      index = end;
    }
  }
  return kept;
}

function endOfVerbatim(sheet: string, index: number): number {
  if (sheet[index] === '"' || sheet[index] === "'") {
    return endOfString(sheet, index);
  }
  if (/^url\((?!\s*['"])/.test(sheet.slice(index))) {
    return positionOf(sheet, ')', index) + 1;
  }
  return index + 1;
}

function endOfString(sheet: string, start: number): number {
  let index = start + 1;
  while (index < sheet.length && sheet[index] !== sheet[start]) {
    index += sheet[index] === '\\' ? 2 : 1;
  }
  return index + 1;
}

function positionOf(sheet: string, marker: string, from: number): number {
  const position = sheet.indexOf(marker, from);
  return position === -1 ? sheet.length : position;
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

describe('screen styles: the sheets under test', () => {
  it('reads every component stylesheet under src/app, not an empty or partial list', () => {
    expect(screenSheets.map(([path]) => path)).toEqual(
      expect.arrayContaining([
        'app.scss',
        'features/dashboard/dashboard.scss',
        'features/games/game-create.scss',
        'shared/ui/paginator/paginator.scss',
      ]),
    );
  });
});

describe('style guards: a comment is neither a rule nor a mention', () => {
  const commentedSheets = [
    [
      'a line comment inside a rule',
      '.card {\n  // .btn-secondary { margin: 0; }\n  color: red;\n}',
    ],
    [
      'a line comment that ends between two halves of a class name',
      '.btn// the line break stays\n-secondary { margin: 0; }',
    ],
    ['a line comment on the last line', '.card { color: red; }\n// .btn-secondary { margin: 0; }'],
    [
      'a block comment over several lines',
      '/*\n  .btn-secondary { margin: 0; }\n*/\n.card { color: red; }',
    ],
  ];

  it.each(commentedSheets)('reads no rule in %s', (_case, sheet) => {
    expect(rulesFor(sheet, '.btn-secondary')).toEqual({});
  });

  it.each(commentedSheets)('counts no mention in %s', (_case, sheet) => {
    expect(mentionsOf(sheet, '.btn-secondary')).toBe(0);
  });
});

describe('style guards: what only looks like a comment hides no copy', () => {
  const copiedSheets = [
    ['a double-quoted string', '.card { content: "//"; } .btn-secondary { margin: 0; }'],
    ['a single-quoted string', ".card { content: '/*'; } .btn-secondary { margin: 0; } /* end */"],
    ['a string with an escaped quote', '.card { content: "\\"//"; } .btn-secondary { margin: 0; }'],
    [
      'an unquoted url',
      '.card { background: url(https://exemple.fr/a.png); } .btn-secondary { margin: 0; }',
    ],
    [
      'a quoted url that holds a parenthesis',
      '.card { background: url("a).png//b"); } .btn-secondary { margin: 0; }',
    ],
    [
      'a quoted url after a space',
      '.card { background: url( "a).png//b"); } .btn-secondary { margin: 0; }',
    ],
    [
      'a quoted data url',
      `.card { background: url("data:image/svg+xml,<svg style='fill:rgb(0,0,0)' xmlns='http://www.w3.org/2000/svg'/>"); } .btn-secondary { margin: 0; }`,
    ],
  ];

  it.each(copiedSheets)('reads the copy after %s', (_case, sheet) => {
    expect(rulesFor(sheet, '.btn-secondary')).toEqual({ '.btn-secondary': { margin: '0' } });
  });

  it.each(copiedSheets)('counts the copy after %s', (_case, sheet) => {
    expect(mentionsOf(sheet, '.btn-secondary')).toBe(1);
  });
});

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

describe('screen styles: the secondary button keeps only its local layout', () => {
  const localLayouts: Record<string, Record<string, Declarations>> = {
    'features/pilot/play.scss': { '.btn-secondary': { 'margin-top': 'auto' } }, // BS-5
    'features/games/game-create.scss': {
      '.btn-secondary': {
        display: 'inline-flex',
        'align-items': 'center',
        gap: '8px',
        'align-self': 'flex-start',
      },
    }, // BS-5
    'features/dashboard/latest-games.scss': {
      '.btn-secondary': { padding: '6px 14px', 'font-size': '13px' },
    }, // BS-6
  };

  it.each(screenSheets)('%s declares no copy of the secondary button (BS-1)', (path, sheet) => {
    expect(rulesFor(sheet, '.btn-secondary')).toEqual(localLayouts[path] ?? {});
  });

  it.each(screenSheets)(
    '%s names the secondary button nowhere else, nested rules included (BS-1)',
    (path, sheet) => {
      expect(mentionsOf(sheet, '.btn-secondary')).toBe(
        Object.keys(localLayouts[path] ?? {}).length,
      );
    },
  );
});

// Le chevron de `.field-select` de la maquette (`quiz-buzzer-question-form.html`), sans `;charset=UTF-8` (sans effet sur une URL encodée).
const SELECT_CHEVRON =
  "data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236b6680' stroke-width='2'%3e%3cpolyline points='6 9 12 15 18 9'/%3e%3c/svg%3e";

describe('global styles: the form fields (design system § 9)', () => {
  it('gives every field label the mono uppercase look, without the padding of a legend', () => {
    expect(rulesFor(globalStyles, '.field-label')).toEqual({
      '.field-label': {
        padding: '0',
        'font-family': 'var(--font-mono)',
        'font-size': '11px',
        'text-transform': 'uppercase',
        'letter-spacing': '0.1em',
        color: 'var(--text-secondary)',
      },
    });
  });

  it('gives every field input its resting, focused and invalid appearance', () => {
    expect(rulesFor(globalStyles, '.field-input')).toEqual({
      '.field-input': {
        width: '100%',
        padding: '10px 12px',
        background: 'var(--bg-base)',
        border: '1px solid var(--border-default)',
        'border-radius': '8px',
        color: 'var(--text-primary)',
        'font-family': 'var(--font-ui)',
        'font-size': '14px',
        outline: 'none',
        transition: 'all 0.15s ease',
      },
      'textarea.field-input': { resize: 'vertical', 'min-height': '80px', 'line-height': '1.5' },
      'select.field-input': {
        appearance: 'none',
        'background-image': `url("${SELECT_CHEVRON}")`,
        'background-repeat': 'no-repeat',
        'background-position': 'right 12px center',
        'background-size': '14px',
        'padding-right': '36px',
        cursor: 'pointer',
      },
      '.field-input:focus': {
        'border-color': 'var(--accent-primary)',
        'box-shadow': '0 0 0 3px var(--accent-primary-soft)',
      },
      ".field-input[aria-invalid='true']": { 'border-color': 'var(--semantic-danger)' },
      '.field-input::placeholder': { color: 'var(--text-muted)' },
    });
  });

  it('keeps the danger border of an invalid field while it has the focus', () => {
    const sheet = withoutComments(globalStyles);
    expect(sheet.indexOf(".field-input[aria-invalid='true']")).toBeGreaterThan(
      sheet.indexOf('.field-input:focus'),
    );
  });

  it('writes every field error in small danger text', () => {
    expect(rulesFor(globalStyles, '.field-error')).toEqual({
      '.field-error': {
        margin: '0',
        color: 'var(--semantic-danger)',
        'font-size': '12px',
      },
    });
  });
});

// La coche de `.choice-checkbox.checked::after` de la maquette, sans `;utf8` (sans effet sur une URL encodée).
const CHECK_MARK =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='20 6 9 17 4 12'/%3E%3C/svg%3E";

describe('global styles: the choice box (mockup .choice-checkbox, decision #271)', () => {
  const box = rulesFor(globalStyles, '.choice-checkbox');

  it('draws a native radio or checkbox as the empty 22px rounded square of the mockup', () => {
    expect(box['.choice-checkbox']).toEqual({
      appearance: 'none',
      width: '22px',
      height: '22px',
      border: '2px solid var(--border-default)',
      'border-radius': '6px',
      cursor: 'pointer',
      'flex-shrink': '0',
      background: 'transparent',
      transition: 'all 0.15s ease',
    });
  });

  it('brightens its border on hover', () => {
    expect(box['.choice-checkbox:hover']).toEqual({ 'border-color': 'var(--text-secondary)' });
  });

  it('fills a checked box in green with a white 12px check mark', () => {
    expect(box['.choice-checkbox:checked']).toEqual({
      background: `var(--semantic-success) url("${CHECK_MARK}") no-repeat center / 12px`,
      'border-color': 'var(--semantic-success)',
    });
  });

  it('fills a checked primary box in violet instead, keeping the check mark', () => {
    expect(box['.choice-checkbox.is-primary:checked']).toEqual({
      'background-color': 'var(--accent-primary)',
      'border-color': 'var(--accent-primary)',
    });
  });

  it('declares no other rule for the box', () => {
    expect(Object.keys(box)).toHaveLength(4);
  });
});

describe('screen styles: the choice box is never redefined by a screen', () => {
  it.each(screenSheets)('%s names the choice box nowhere, nested rules included', (_path, sheet) => {
    expect(mentionsOf(sheet, '.choice-checkbox')).toBe(0);
  });
});

describe('global styles: the slider (design system § 9, Range sliders, decision #271)', () => {
  const slider = rulesFor(globalStyles, '.field-range');
  const thumb = {
    width: '14px',
    height: '14px',
    background: 'white',
    'border-radius': '50%',
    'box-shadow': '0 2px 6px rgba(0, 0, 0, 0.4), 0 0 0 2px var(--accent-primary)',
    cursor: 'pointer',
  };

  it('draws a 6px track filled with the violet to magenta gradient up to the value, the thumb centre included', () => {
    expect(slider['.field-range']).toEqual({
      appearance: 'none',
      width: '100%',
      height: '6px',
      margin: '12px 0 8px',
      background:
        'linear-gradient(90deg, var(--accent-primary), var(--accent-vivid)) 0 / calc(7px + (100% - 14px) * var(--range-fill, 0)) 100% no-repeat, var(--bg-base)',
      'border-radius': '3px',
      cursor: 'pointer',
    });
  });

  it('draws a single white thumb with a violet halo, in Chromium and in Firefox', () => {
    expect(slider['.field-range::-webkit-slider-thumb']).toEqual({ appearance: 'none', ...thumb });
    expect(slider['.field-range::-moz-range-thumb']).toEqual({ border: '0', ...thumb });
  });

  it('declares no other rule for the slider', () => {
    expect(Object.keys(slider)).toHaveLength(3);
  });
});

describe('screen styles: the slider is never redefined by a screen', () => {
  it.each(screenSheets)('%s names the slider nowhere, nested rules included', (_path, sheet) => {
    expect(mentionsOf(sheet, '.field-range')).toBe(0);
  });
});

describe('global styles: the field that groups a label, its input and its message', () => {
  it('stacks every field in a 6px-gap column', () => {
    expect(rulesFor(globalStyles, '.field')['.field']).toEqual({
      display: 'flex',
      'flex-direction': 'column',
      gap: '6px',
    });
  });
});

describe('screen styles: the field keeps only the 8px gap of the dialogs', () => {
  const dialogGap: Declarations = { gap: '8px' };
  const localLayouts: Record<string, Declarations> = {
    'shared/ui/name-dialog/name-dialog.scss': dialogGap,
    'features/sounds/sound-upload-dialog.scss': dialogGap,
  };

  it.each(screenSheets)(
    '%s declares on the field no rule but the 8px gap of the dialogs, nested rules included',
    (path, sheet) => {
      expect(rulesFor(sheet, '.field')['.field']).toEqual(localLayouts[path]);
    },
  );
});

describe('screen styles: the form fields keep only their local layout', () => {
  const fieldClasses = ['.field-label', '.field-input', '.field-error'];

  function fieldRulesOf(sheet: string): Record<string, Declarations> {
    return Object.assign({}, ...fieldClasses.map((className) => rulesFor(sheet, className)));
  }

  function fieldMentionsOf(sheet: string): number {
    return fieldClasses.reduce((total, className) => total + mentionsOf(sheet, className), 0);
  }

  const localLayouts: Record<string, Record<string, Declarations>> = {
    'features/games/game-create.scss': {
      '.field-label': { display: 'flex', 'align-items': 'center', gap: '10px' },
    },
  };

  it.each(screenSheets)('%s declares no copy of the form fields', (path, sheet) => {
    expect(fieldRulesOf(sheet)).toEqual(localLayouts[path] ?? {});
  });

  it.each(screenSheets)(
    '%s names the form fields nowhere else, nested rules included',
    (path, sheet) => {
      expect(fieldMentionsOf(sheet)).toBe(Object.keys(localLayouts[path] ?? {}).length);
    },
  );
});

describe('screen styles: the jingle select is the global select field (decision #271)', () => {
  const soundPanel = screenSheets.find(([path]) => path === 'features/pilot/sound-panel.scss')?.[1] ?? '';

  it('keeps on the jingle select only its place in the row, its look coming from the field input', () => {
    expect(rulesFor(soundPanel, '.jingle-select')).toEqual({
      '.jingle-select': { flex: '1', 'min-width': '0' },
    });
  });
});

describe('screen styles: the field error is the global one', () => {
  it.each(screenSheets)(
    '%s declares no local copy of the field error, under another name',
    (path, sheet) => {
      expect(rulesFor(sheet, '.upload-error')).toEqual({});
      expect(mentionsOf(sheet, '.upload-error')).toBe(0);
    },
  );
});

describe('global styles: the error state of a list that cannot be loaded', () => {
  it('shows every load failure as a dashed box with a centred danger message', () => {
    expect(rulesFor(globalStyles, '.error-state')).toEqual({
      '.error-state': {
        margin: '0',
        padding: '40px 24px',
        background: 'var(--bg-surface)',
        border: '1px dashed var(--border-default)',
        'border-radius': '12px',
        'font-size': '14px',
        'text-align': 'center',
        color: 'var(--semantic-danger)',
      },
    });
  });
});

describe('screen styles: the error state is never redefined by a screen', () => {
  it.each(screenSheets)(
    '%s names the error state nowhere, nested rules included',
    (_path, sheet) => {
      expect(mentionsOf(sheet, '.error-state')).toBe(0);
    },
  );
});

describe('global styles: the page title (design system § 3)', () => {
  it('sets every page title in the 32px bold display font', () => {
    expect(rulesFor(globalStyles, '.page-title')).toEqual({
      '.page-title': {
        margin: '0',
        'font-family': 'var(--font-display)',
        'font-size': '32px',
        'font-weight': '700',
        'letter-spacing': '-0.02em',
        color: 'var(--text-primary)',
      },
    });
  });
});

describe('screen styles: the page title is never redefined by a screen', () => {
  it.each(screenSheets)(
    '%s names the page title nowhere, nested rules included',
    (_path, sheet) => {
      expect(mentionsOf(sheet, '.page-title')).toBe(0);
    },
  );
});

describe('global styles: the page header (decision #243)', () => {
  it('lines up every page header on the baseline of its title, 12px apart (PH-1)', () => {
    expect(rulesFor(globalStyles, '.page-header')).toEqual({
      '.page-header': {
        display: 'flex',
        'align-items': 'baseline',
        gap: '12px',
      },
    });
  });
});

describe('screen styles: the page header keeps only the bottom margin of the lists', () => {
  const listMargin: Record<string, Declarations> = { '.page-header': { 'margin-bottom': '24px' } };
  const localLayouts: Record<string, Record<string, Declarations>> = {
    'features/themes/theme-list.scss': listMargin,
    'features/quizzes/quiz-list.scss': listMargin,
    'features/questions/question-list.scss': listMargin,
    'features/sounds/sound-list.scss': listMargin,
    'features/games/game-list.scss': listMargin,
  };

  it.each(screenSheets)(
    '%s declares on the page header no rule but the 24px bottom margin of the lists (PH-2)',
    (path, sheet) => {
      expect(rulesFor(sheet, '.page-header')).toEqual(localLayouts[path] ?? {});
    },
  );

  it.each(screenSheets)(
    '%s names the page header nowhere else, nested rules included (PH-2)',
    (path, sheet) => {
      expect(mentionsOf(sheet, '.page-header')).toBe(Object.keys(localLayouts[path] ?? {}).length);
    },
  );
});

describe('global styles: the page count (total badge of the lists)', () => {
  it('shows every page count as a mono pill in the soft primary accent, with normal spacing even inside a field label', () => {
    expect(rulesFor(globalStyles, '.page-count')).toEqual({
      '.page-count': {
        'font-family': 'var(--font-mono)',
        'font-size': '12px',
        'font-weight': '500',
        'letter-spacing': 'normal',
        padding: '4px 10px',
        'border-radius': '999px',
        background: 'var(--accent-primary-soft)',
        color: 'var(--accent-primary)',
      },
    });
  });
});

describe('screen styles: the page count is never redefined by a screen', () => {
  it.each(screenSheets)(
    '%s names the page count nowhere, nested rules included',
    (_path, sheet) => {
      expect(mentionsOf(sheet, '.page-count')).toBe(0);
    },
  );
});

describe('global styles: the panel head of the pilot screen (docs/quiz-buzzer-pilotage.html)', () => {
  it('lays out every panel head as a bordered row, its children spread 10px apart', () => {
    expect(rulesFor(globalStyles, '.panel-head')).toEqual({
      '.panel-head': {
        display: 'flex',
        'align-items': 'center',
        'justify-content': 'space-between',
        gap: '10px',
        padding: '9px 14px',
        'border-bottom': '1px solid var(--border-subtle)',
      },
    });
  });

  it('sets every panel title in the muted 10px mono capitals, its icon in the accent', () => {
    expect(rulesFor(globalStyles, '.panel-title')).toEqual({
      '.panel-title': {
        display: 'flex',
        'align-items': 'center',
        gap: '7px',
        'font-family': 'var(--font-mono)',
        'font-size': '10px',
        'letter-spacing': '0.15em',
        'text-transform': 'uppercase',
        color: 'var(--text-muted)',
      },
      '.panel-title app-icon': { color: 'var(--accent-primary)' },
    });
  });

  it('sets every panel meta in the secondary 11px mono, its bold parts in the primary text', () => {
    expect(rulesFor(globalStyles, '.panel-meta')).toEqual({
      '.panel-meta': {
        'font-family': 'var(--font-mono)',
        'font-size': '11px',
        color: 'var(--text-secondary)',
      },
      '.panel-meta b': { color: 'var(--text-primary)' },
    });
  });
});

describe('screen styles: the panel head is never redefined by a screen', () => {
  it.each(['.panel-head', '.panel-title', '.panel-meta'])(
    'names %s in no component stylesheet, nested rules included',
    (className) => {
      for (const [path, sheet] of screenSheets) {
        expect([path, mentionsOf(sheet, className)]).toEqual([path, 0]);
      }
    },
  );
});

describe('screen styles: the question banks of the quiz form keep their own title', () => {
  const quizForm = screenSheets.find(([path]) => path === 'features/quizzes/quiz-form.scss')?.[1] ?? '';

  it('sets the bank title as before, the global panel title being out of its reach', () => {
    expect(rulesFor(quizForm, '.bank-title')).toEqual({
      '.bank-title': {
        margin: '0',
        'font-family': 'var(--font-mono)',
        'font-size': '11px',
        'text-transform': 'uppercase',
        'letter-spacing': '0.1em',
        color: 'var(--text-secondary)',
      },
    });
  });
});

describe('screen styles: the counts outside the lists are the page count of the lists', () => {
  it.each([
    'features/lobby/lobby.scss', // decision #244
    'features/games/game-create.scss', // decision #245
  ])('leaves %s without a local count pill, nested rules included', (path) => {
    const sheet = screenSheets.find(([sheetPath]) => sheetPath === path)?.[1];

    expect(sheet).toBeDefined();
    expect(mentionsOf(sheet ?? '', '.count')).toBe(0);
  });
});

describe('screen styles: the label of the "Nouveau thème" header button (this fix)', () => {
  const themeList = screenSheets.find(([path]) => path === 'features/themes/theme-list.scss')?.[1] ?? '';

  it('rests the label on the baseline of the page title, the icon staying centered', () => {
    expect(rulesFor(themeList, '.btn-label')).toEqual({ '.btn-label': { 'align-self': 'baseline' } });
    expect(themeList.match(/align-self/g)).toHaveLength(1);
  });
});

describe('global styles: the section card of the forms (design system, Section card)', () => {
  it('lays out every form section as a 16px-gap surface card, fieldset included (FS-1)', () => {
    expect(rulesFor(globalStyles, '.form-section')).toEqual({
      '.form-section': {
        display: 'flex',
        'flex-direction': 'column',
        gap: '16px',
        'min-width': '0',
        margin: '0',
        padding: '22px',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
        'border-radius': '14px',
      },
    });
  });
});

describe('screen styles: the section card is never redefined by a screen', () => {
  it.each(screenSheets)(
    '%s names the section card nowhere, nested rules included (FS-2)',
    (_path, sheet) => {
      expect(mentionsOf(sheet, '.form-section')).toBe(0);
    },
  );
});

describe('global styles: the reset of the mockups (RS-1)', () => {
  it('gives every element a border box and no default margin or padding', () => {
    expect(rulesFor(globalStyles, '*')).toEqual({
      '*': { 'box-sizing': 'border-box', margin: '0', padding: '0' },
    });
  });
});

describe('global styles: the color of each buzzer (design system, Couleurs des 10 buzzers, CA-70)', () => {
  // Le bas du dégradé des avatars, buzzer par buzzer, comme `.bN` des maquettes du pilotage.
  it.each([
    [1, '#2da6ba'],
    [2, '#3a6acc'],
    [3, '#6e3fcc'],
    [4, '#cc2c66'],
    [5, '#cc5436'],
    [6, '#d49b08'],
    [7, '#7eb91f'],
    [8, '#2ba558'],
    [9, '#1ea876'],
    [10, '#5a3fcc'],
  ])('gives an element of buzzer %i its color and the gradient of its avatar', (buzzer, deep) => {
    const selector = `[data-buzzer='${buzzer}']`;

    expect(rulesFor(globalStyles, selector)).toEqual({
      [selector]: {
        '--player-color': `var(--buzzer-${buzzer})`,
        '--player-gradient': `linear-gradient(135deg, var(--buzzer-${buzzer}), ${deep})`,
      },
    });
  });
});

describe('global styles: the stripe of the buzzer colors (lobby-10p, .lobby-header::before, decision #277)', () => {
  // Le liseré de l'en-tête du lobby mêle cinq couleurs de buzzers : il vit dans la feuille globale, seule à nommer les jetons `--buzzer-N`.
  it('blends the colors of the buzzers 1, 3, 4, 6 and 8 from left to right', () => {
    // Le bloc `:root` suit l'`@import` de la feuille : son sélecteur lu commence par l'import.
    const root = Object.entries(rulesFor(globalStyles, ':root')).find(([selector]) => selector.endsWith(':root'))?.[1];

    expect(root?.['--buzzers-stripe']).toBe(
      'linear-gradient(90deg, var(--buzzer-1), var(--buzzer-3), var(--buzzer-4), var(--buzzer-6), var(--buzzer-8))',
    );
  });

  it('is read by the header of the lobby', () => {
    const lobby = screenSheets.find(([path]) => path === 'features/lobby/lobby.scss')?.[1] ?? '';

    expect(mentionsOf(lobby, 'var(--buzzers-stripe)')).toBe(1);
  });
});

describe('screen styles: a screen reads the color of a buzzer, never maps it (CA-70)', () => {
  it.each(screenSheets)('%s names no buzzer token: it reads --player-color and --player-gradient', (_path, sheet) => {
    expect(mentionsOf(sheet, '--buzzer-')).toBe(0);
  });

  it.each([
    'features/lobby/lobby-slot.scss',
  ])('%s draws its avatars on the gradient of the buzzer', (path) => {
    const sheet = screenSheets.find(([sheetPath]) => sheetPath === path)?.[1] ?? '';

    expect(mentionsOf(sheet, 'var(--player-gradient')).toBeGreaterThan(0);
  });
});

describe('screen styles: after a SPEED buzz, the ambient background and the zap icon take the color of the buzzer (CA-62, CA-69, CA-70)', () => {
  const sheetOf = (path: string) => screenSheets.find(([sheetPath]) => sheetPath === path)?.[1] ?? '';
  const play = sheetOf('features/pilot/play.scss');

  // Design system § 4 : « SPEED après buzz : 1er gradient avec couleur du buzzeur » ; indigo de `speed-buzzed` à défaut.
  it('draws the first gradient of the buzzed background in the color of the buzzer', () => {
    expect(rulesFor(play, "[data-ambient='buzzed']")[":host([data-ambient='buzzed'])"]['background-image']).toMatch(
      /^radial-gradient\(ellipse 80% 50% at 50% 30%, color-mix\(in srgb, var\(--player-color, #7c5cf5\) 18%, transparent\), transparent 70%\),/,
    );
  });

  it('keeps the color of the buzzer on the background only: every block of the page drops it', () => {
    expect(rulesFor(play, ':host > *')).toEqual({
      ':host > *': { '--player-color': 'initial', '--player-gradient': 'initial' },
    });
  });

  it('colors the zap icon of the footer with the buzzer of the player who holds the question', () => {
    expect(rulesFor(sheetOf('features/pilot/speed-control.scss'), '.footer-summary[data-buzzer]')).toEqual({
      'app-pilot-footer .footer-summary[data-buzzer] app-icon': { color: 'var(--player-color, var(--accent-vivid))' },
    });
  });
});

// Le classement permanent (`.ranking`, `.rank-*` de `docs/quiz-buzzer-pilotage.html`, US-ANG-008 CA-83 à CA-85). jsdom ne calcule pas les styles :
// on lit la feuille. Les dix lignes de 30 px tiennent sans défilement (CA-71, CA-83).
describe('screen styles: the permanent ranking takes the mockup look (CA-83 to CA-85)', () => {
  const panel = screenSheets.find(([path]) => path === 'features/pilot/ranking-panel.scss')?.[1] ?? '';
  const ruleOf = (selector: string): Declarations => rulesFor(panel, selector)[selector] ?? {};

  it('lays each line on the grid of the mockup: rank, avatar, name, live state, score, move, 30 px high', () => {
    expect(ruleOf('.rank-row')).toMatchObject({ display: 'grid', 'grid-template-columns': '22px 22px 1fr 16px 92px 28px', height: '30px' });
  });

  // Les noms jusqu'à 50 caractères du hub tiennent sur une ligne, coupés par « … » (décision #312 B) ; le nom entier est dans l'infobulle.
  it('cuts a long name with an ellipsis on one line', () => {
    expect(ruleOf('.rank-name')).toMatchObject({ 'white-space': 'nowrap', overflow: 'hidden', 'text-overflow': 'ellipsis' });
  });

  // Or, argent, bronze selon la valeur du rang du hub (`data-podium`), pas la place de la ligne (`:nth-child` de la maquette).
  it.each([
    ['1', '#fbbf24'],
    ['2', '#cbd5e1'],
    ['3', '#d97706'],
  ])('writes the rank %s in its podium color %s', (rank, color) => {
    expect(ruleOf(`.rank-row[data-podium='${rank}'] .rank-pos`)).toMatchObject({ color, 'font-weight': '700' });
  });

  it('draws the avatar in the flat color of the buzzer, neutral without buzzer of 1 to 10 (CA-70)', () => {
    expect(ruleOf('.rank-av')).toMatchObject({ background: 'var(--player-color, var(--bg-surface-3))' });
  });

  it.each([
    ['ok', 'var(--semantic-success)'],
    ['wait', 'var(--text-muted)'],
    ['off', 'var(--semantic-warning)'],
    ['buzz', 'var(--accent-vivid)'],
  ])('colors the live icon of tone %s with %s', (tone, color) => {
    expect(ruleOf(`.rank-live[data-tone='${tone}']`)).toMatchObject({ color });
  });

  it.each([
    ['up', 'var(--semantic-success)'],
    ['down', 'var(--semantic-danger)'],
    ['same', 'var(--text-muted)'],
  ])('colors the move %s with %s', (move, color) => {
    expect(ruleOf(`.rank-evo[data-move='${move}']`)).toMatchObject({ color });
  });

  it('highlights the buzzer and greens the winners', () => {
    expect(ruleOf('.rank-row.hl')).toMatchObject({
      background: 'color-mix(in srgb, var(--accent-vivid) 14%, transparent)',
      'box-shadow': 'inset 2px 0 0 var(--accent-vivid)',
    });
    expect(ruleOf('.rank-row.won')).toMatchObject({ background: 'var(--semantic-success-soft)' });
    expect(ruleOf('.gain')).toMatchObject({ color: 'var(--semantic-success)' });
  });

  // Le même clignotement sous deux noms : le nom qui change relance l'animation à chaque classement diffusé (CA-85).
  it('runs the same flash under the name of each broadcast', () => {
    expect(ruleOf(":host([data-flash='odd'])")['animation']).toBe('flash-odd 1.2s ease-out');
    expect(ruleOf(":host([data-flash='even'])")['animation']).toBe('flash-even 1.2s ease-out');
  });
});

// Le glisser se fait aux événements pointeur, à la souris comme au doigt (CA-81, choix 3 de la session) : sans `touch-action: none`, un
// navigateur tactile prend le geste pour un défilement et annule le glisser (`pointercancel`). La maquette n'a pas cette règle.
describe('screen styles: an unlocked tile follows the finger, not the scroll of the page (CA-81)', () => {
  const seat = screenSheets.find(([path]) => path === 'features/pilot/table-seat.scss')?.[1] ?? '';

  it('keeps the touch gestures of an unlocked tile for the drag', () => {
    expect(rulesFor(seat, ':host(.editing)')[':host(.editing)']).toMatchObject({ 'touch-action': 'none' });
  });
});

// La taille d'une tuile (150 × 58 px) et la marge du haut du plan (14 px) ne sont écrites que dans `seat-layout.ts` (`SEAT`, `PLAN_TOP`) :
// `PilotTable` les pose sur le plan, les feuilles les y lisent, pour rendre et borner une tuile comme pendant le glisser (CA-81, CA-82).
describe('screen styles: a tile is sized and bounded from the plan (CA-81, CA-82)', () => {
  const seat = screenSheets.find(([path]) => path === 'features/pilot/table-seat.scss')?.[1] ?? '';
  const table = screenSheets.find(([path]) => path === 'features/pilot/pilot-table.scss')?.[1] ?? '';

  it('takes the size of a tile from the plan, and centres the enlarged buzzer on it', () => {
    expect(rulesFor(seat, ':host')[':host']).toMatchObject({ width: 'calc(var(--seat-width) * 1px)', height: 'calc(var(--seat-height) * 1px)' });
    expect(rulesFor(seat, ":host([data-kind='buzzed'])")[":host([data-kind='buzzed'])"]).toMatchObject({
      'margin-left': 'calc((var(--seat-width) - 250) * 0.5px)',
      'margin-top': 'calc((var(--seat-height) - 112) * 0.5px)',
    });
  });

  it('bounds a tile within the plan with the size of a tile and the margin at the top', () => {
    expect(rulesFor(table, 'app-table-seat')['app-table-seat']).toEqual({
      left: 'clamp(0px, calc(var(--seat-x) * 100% + var(--seat-dx) * 1px), calc(100% - var(--seat-width) * 1px))',
      top: 'clamp(calc(var(--plan-top) * 1px), calc(var(--seat-y) * 100% + var(--seat-dy) * 1px), calc(100% - var(--seat-height) * 1px))',
    });
  });
});

// Maquette `quiz-buzzer-toasts.html` et design system § 16 : les règles du rendu d'un toast. jsdom ne calcule pas les styles : on lit les feuilles.
describe('screen styles: a toast takes the mockup look (toasts, design system § 16)', () => {
  const toastSheet = screenSheets.find(([path]) => path === 'core/toast/toast.scss')?.[1] ?? '';
  const containerSheet = screenSheets.find(([path]) => path === 'core/toast/toast-container.scss')?.[1] ?? '';
  const ruleOf = (selector: string, sheet = toastSheet): Declarations =>
    Object.fromEntries(
      Object.entries(rulesFor(sheet, selector)[selector] ?? {}).map(([name, value]) => [name, value.replace(/\s+/g, ' ')]),
    );

  it('reads the toast stylesheet, not an empty one', () => {
    expect(toastSheet).not.toBe('');
  });

  it('draws the card on the dark surface with the primary text, the double shadow and the mockup slide-in (REPRIS 1)', () => {
    expect(ruleOf(':host')).toEqual({
      display: 'flex',
      'align-items': 'flex-start',
      gap: '12px',
      position: 'relative',
      overflow: 'hidden',
      padding: '14px 16px 14px 18px',
      'border-radius': '12px',
      background: 'var(--bg-surface)',
      border: '1px solid var(--border-default)',
      color: 'var(--text-primary)',
      'box-shadow': '0 0 0 1px rgba(255, 255, 255, 0.04), 0 12px 32px -8px rgba(0, 0, 0, 0.6)',
      'pointer-events': 'auto',
      animation: 'toast-slide-in 350ms cubic-bezier(0.16, 1, 0.3, 1) backwards',
    });
  });

  it('draws a 3 pixel stripe in the color of the type along the left edge (REPRIS 2)', () => {
    expect(ruleOf(':host::before')).toEqual({
      content: '""',
      position: 'absolute',
      top: '0',
      left: '0',
      bottom: '0',
      width: '3px',
      background: 'var(--variant-color)',
      'border-radius': '12px 0 0 12px',
    });
  });

  it.each([
    ['success', '--semantic-success'],
    ['info', '--accent-secondary'],
    ['warning', '--semantic-warning'],
  ])('gives a %s toast its color and its soft tint, with no halo (REPRIS 2)', (type, token) => {
    expect(ruleOf(`:host.toast-${type}`)).toEqual({
      '--variant-color': `var(${token})`,
      '--variant-soft': `var(${token}-soft)`,
    });
  });

  it('gives an error toast its color and its soft tint, with a discreet red halo (REPRIS 2)', () => {
    expect(ruleOf(':host.toast-error')).toEqual({
      '--variant-color': 'var(--semantic-danger)',
      '--variant-soft': 'var(--semantic-danger-soft)',
      'box-shadow': '0 0 0 1px rgba(239, 68, 68, 0.15), 0 12px 32px -8px rgba(0, 0, 0, 0.6), 0 0 28px rgba(239, 68, 68, 0.12)',
    });
  });

  it('draws the type icon in a 32 pixel box tinted with the soft color of the type (REPRIS 3)', () => {
    expect(ruleOf('.toast-icon')).toEqual({
      width: '32px',
      height: '32px',
      'border-radius': '9px',
      background: 'var(--variant-soft)',
      color: 'var(--variant-color)',
      display: 'flex',
      'align-items': 'center',
      'justify-content': 'center',
      'flex-shrink': '0',
    });
  });

  it('pulses the icon of an error toast with the keyframes of the mockup (REPRIS 9)', () => {
    expect(ruleOf(':host.toast-error .toast-icon')).toEqual({ animation: 'pulse-error-icon 2s ease-in-out infinite' });
    expect(withoutComments(globalStyles).replace(/\s+/g, ' ')).toContain(
      '@keyframes pulse-error-icon { 0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.4); } 50% { box-shadow: 0 0 0 6px rgba(239, 68, 68, 0); } }',
    );
  });

  it('lets the body take the remaining width and stack the message over the action (REPRIS 4, 6)', () => {
    expect(ruleOf('.toast-body')).toEqual({
      flex: '1',
      display: 'flex',
      'flex-direction': 'column',
      gap: '3px',
      'min-width': '0',
    });
  });

  it('writes the message in the primary text, in the title weight of the mockup', () => {
    expect(ruleOf('.toast-message')).toEqual({
      'font-size': '14px',
      'font-weight': '600',
      color: 'var(--text-primary)',
      'letter-spacing': '-0.01em',
      'line-height': '1.3',
    });
  });

  it('draws the dismiss button as a muted 22 pixel square at the right, lit by surface-2 on hover (REPRIS 4)', () => {
    expect(ruleOf('.toast-close')).toEqual({
      width: '22px',
      height: '22px',
      padding: '0',
      'border-radius': '6px',
      background: 'transparent',
      border: 'none',
      color: 'var(--text-muted)',
      cursor: 'pointer',
      display: 'flex',
      'align-items': 'center',
      'justify-content': 'center',
      'flex-shrink': '0',
      transition: 'all 0.15s ease',
      'margin-top': '-1px',
    });
    expect(ruleOf('.toast-close:hover')).toEqual({ background: 'var(--bg-surface-2)', color: 'var(--text-primary)' });
  });

  it('lays a 2 pixel track of surface-2 along the bottom edge, with a glowing bar that shrinks over the duration (REPRIS 5)', () => {
    expect(ruleOf('.toast-progress')).toEqual({
      position: 'absolute',
      bottom: '0',
      left: '0',
      right: '0',
      height: '2px',
      background: 'var(--bg-surface-2)',
      overflow: 'hidden',
      'pointer-events': 'none',
    });
    expect(ruleOf('[data-testid="progressBar"]')).toEqual({
      height: '100%',
      background: 'var(--variant-color)',
      'box-shadow': '0 0 8px var(--variant-color)',
      'transform-origin': 'left center',
      animation: 'progress-shrink linear forwards',
    });
  });

  it('draws the action as a bordered pill tinted with the color of the type (REPRIS 6)', () => {
    expect(ruleOf('.toast-action')).toEqual({
      'align-self': 'flex-start',
      'margin-top': '8px',
      display: 'inline-flex',
      'align-items': 'center',
      gap: '5px',
      padding: '5px 10px',
      border: '1px solid color-mix(in srgb, var(--variant-color) 30%, transparent)',
      'border-radius': '6px',
      background: 'var(--variant-soft)',
      color: 'var(--variant-color)',
      'font-family': 'var(--font-ui)',
      'font-size': '12px',
      'font-weight': '600',
      cursor: 'pointer',
      transition: 'all 0.15s ease',
    });
    expect(ruleOf('.toast-action:hover')).toEqual({ background: 'color-mix(in srgb, var(--variant-color) 18%, transparent)' });
  });

  it('keeps no trace of the former underlined link action', () => {
    expect(mentionsOf(toastSheet, '[data-testid="toast-action"]')).toBe(0);
    expect(mentionsOf(toastSheet, 'text-decoration')).toBe(0);
  });

  it('stacks the toasts from the top down in order of arrival, so the newest sits at the bottom of the container (REPRIS 7)', () => {
    expect(ruleOf(':host', containerSheet)).toEqual({
      position: 'fixed',
      bottom: '20px',
      right: '20px',
      display: 'flex',
      'flex-direction': 'column',
      gap: '10px',
      width: '380px',
      'max-width': 'calc(100vw - 40px)',
      'z-index': '100',
      'pointer-events': 'none',
    });
  });

  it.each([
    [1, '0s'],
    [2, '0.08s'],
    [3, '0.16s'],
    [4, '0.24s'],
    [5, '0.32s'],
  ])('enters the toast in position %s with a delay of %s, one step per toast above it (REPRIS 9)', (position, delay) => {
    expect(ruleOf(`:host(:nth-child(${position}))`)).toEqual({ 'animation-delay': delay });
  });
});

// Maquette `quiz-buzzer-pilotage-results.html` : chaque entrée du podium est une carte, comme une ligne du classement complet. jsdom ne calcule pas les styles : on lit la feuille.
describe('screen styles: a podium entry is a card like a ranking row (pilotage-results)', () => {
  const results = screenSheets.find(([path]) => path === 'features/games/game-results.scss')?.[1] ?? '';
  const card: Declarations = {
    display: 'grid',
    'align-items': 'center',
    gap: '12px',
    padding: '12px 16px',
    background: 'var(--bg-surface)',
    border: '1px solid var(--border-subtle)',
    'border-radius': '12px',
    color: 'var(--text-primary)',
  };

  it('draws each podium entry as the card of the ranking rows, outlined in its medal color', () => {
    expect(rulesFor(results, '.podium-entry')['.podium-entry']).toEqual({
      ...card,
      'grid-template-columns': 'auto auto 1fr auto auto',
      'border-color': 'var(--medal-color)',
      'box-shadow': '0 0 24px -8px var(--medal-color)',
    });
  });

  it('draws each ranking row as the same card', () => {
    expect(rulesFor(results, '.ranking-row')['.ranking-row']).toEqual({
      ...card,
      'grid-template-columns': '2em 1fr auto auto',
    });
  });

  it('writes the resume mention of the detail in small secondary text, outside the cards (decision #306)', () => {
    expect(rulesFor(results, '.detail-note')).toEqual({
      '.detail-note': { margin: '0 0 12px', 'font-size': '13px', color: 'var(--text-secondary)' },
    });
  });
});

describe('global styles: the level colors (design system, "Couleurs des niveaux de difficulté", US-ANG-004 CA-3)', () => {
  // La feuille globale définit les cinq jetons ; la liste des quiz les lit pour ses badges de niveau.
  it.each([
    [1, '#4dd4e8'],
    [2, '#6ba6f0'],
    [3, '#9d6bff'],
    [4, '#d946ef'],
    [5, '#ff4d8f'],
  ])('defines --level-%i as %s', (level, color) => {
    const root = Object.entries(rulesFor(globalStyles, ':root')).find(([selector]) => selector.endsWith(':root'))?.[1];

    expect(root?.[`--level-${level}`]).toBe(color);
  });
});

// jsdom ne distingue pas un focus venu de la souris d'un focus clavier : la règle est lue, le rendu est vu au navigateur (PR).
describe('screen styles: the pencil of a lobby slot (US-ANG-007 CA-34)', () => {
  it('shows under the hover of the slot and under the keyboard focus only, not under the focus a closing dialog gives back', () => {
    const [, sheet] = screenSheets.find(([path]) => path === 'features/lobby/lobby-slot.scss')!;

    const shown = Object.entries(rulesFor(sheet, '.slot-actions'))
      .filter(([, declarations]) => declarations['opacity'] === '1')
      .map(([selector]) => selector);

    expect(shown).toEqual([':host(:hover) .slot-actions', '.slot-actions:has(:focus-visible)']);
  });

  it('eases the hover of its button as the mockup does', () => {
    const [, sheet] = screenSheets.find(([path]) => path === 'features/lobby/lobby-slot.scss')!;

    expect(rulesFor(sheet, '.slot-action')['.slot-action']['transition']).toBe('all 0.15s ease');
  });
});

// Le nom du jingle choisi, lu en entier sous la rangée du panneau « Son » du pilotage : il passe à la ligne au lieu d'être coupé (le select, lui, le coupe).
// jsdom ne calcule pas les styles : on lit la feuille.
describe('screen styles: the sound panel shows the whole name of the chosen jingle', () => {
  const sheet = screenSheets.find(([path]) => path === 'features/pilot/sound-panel.scss')?.[1] ?? '';
  const chosen = rulesFor(sheet, '.jingle-chosen')['.jingle-chosen'] ?? {};

  it('wraps a long name on several lines, even without a space', () => {
    expect(chosen).toMatchObject({ 'overflow-wrap': 'anywhere' });
  });

  it('does not cut the name with an ellipsis', () => {
    expect(chosen).not.toHaveProperty('text-overflow');
    expect(chosen).not.toHaveProperty('overflow');
    expect(chosen['white-space']).not.toBe('nowrap');
  });
});

// Le nom d'un jingle va jusqu'à 50 caractères au hub : la carte le montre en entier, à la ligne s'il le faut, au lieu de le couper par « … »
// (US-ANG-005 CA-1). jsdom ne calcule pas les styles : on lit la feuille.
describe('screen styles: the card of a jingle shows its whole name (US-ANG-005)', () => {
  const sheet = screenSheets.find(([path]) => path === 'features/sounds/sound-list.scss')?.[1] ?? '';
  const title = rulesFor(sheet, '.sound-card-title')['.sound-card-title'] ?? {};

  it('wraps a long name on several lines, even without a space', () => {
    expect(title).toMatchObject({ 'overflow-wrap': 'anywhere', 'min-width': '0' });
  });

  it('does not cut the name with an ellipsis', () => {
    expect(title).not.toHaveProperty('text-overflow');
    expect(title).not.toHaveProperty('overflow');
    expect(title['white-space']).not.toBe('nowrap');
  });

  it('keeps the trash can on the first line of a name that wraps', () => {
    expect(rulesFor(sheet, '.sound-card-header')['.sound-card-header']).toMatchObject({ 'align-items': 'flex-start' });
  });
});

describe('screen styles: the active game banner and the header button of the dashboard take the mockup look (quiz-buzzer-dashboard.html)', () => {
  const dashboard = new Map(screenSheets).get('features/dashboard/dashboard.scss') ?? '';

  it('blends the banner from violet to pink, its icon, text and button on one row', () => {
    expect(rulesFor(dashboard, '.active-game-banner')['.active-game-banner']).toMatchObject({
      display: 'flex',
      'align-items': 'center',
      gap: '20px',
      background:
        'linear-gradient(135deg, var(--accent-primary-soft) 0%, var(--accent-vivid-soft) 100%)',
      border: '1px solid var(--accent-primary)',
    });
  });

  it('sets the icon, the status and the button of the banner in the vivid pink, never in cyan', () => {
    const rules = rulesFor(dashboard, '.active-game');

    expect(rules['.active-game-icon']['background']).toBe('var(--accent-vivid)');
    expect(rules['.active-game-label']['color']).toBe('var(--accent-vivid)');
    expect(rules['.active-game-button']).toMatchObject({
      background: 'var(--accent-vivid)',
      color: 'white',
    });
    expect(JSON.stringify(rules)).not.toContain('--accent-secondary');
  });

  it('wraps a long quiz name instead of pushing the button out of the banner', () => {
    const rules = rulesFor(dashboard, '.active-game');

    expect(rules['.active-game-text']).toMatchObject({ flex: '1', 'min-width': '0' });
    expect(rules['.active-game-title']['overflow-wrap']).toBe('anywhere');
    expect(rules['.active-game-button']['flex-shrink']).toBe('0');
  });

  it('darkens the free new game button on hover, with a token that exists', () => {
    expect(rulesFor(dashboard, '.new-game-button')['.new-game-button:hover']).toEqual({
      background: 'var(--accent-primary-hover)',
    });
    expect(withoutComments(globalStyles)).toContain('--accent-primary-hover: #8a52ff;');
  });

  it('darkens the resume button on hover, with a token that exists', () => {
    expect(rulesFor(dashboard, '.active-game-button')['.active-game-button:hover']).toEqual({
      background: 'var(--accent-vivid-hover)',
      'box-shadow': '0 4px 16px var(--accent-vivid-glow)',
    });
    expect(withoutComments(globalStyles)).toContain('--accent-vivid-hover: #ff3a82;');
  });

  it('greys the locked new game button, hovered or not', () => {
    const rules = rulesFor(dashboard, '.new-game-button');
    const grey = {
      background: 'var(--bg-surface-2)',
      'border-color': 'var(--border-default)',
      color: 'var(--text-muted)',
      cursor: 'not-allowed',
      'box-shadow': 'none',
    };

    expect(rules[".new-game-button[aria-disabled='true']"]).toEqual(grey);
    expect(rules[".new-game-button[aria-disabled='true']:hover"]).toEqual(grey);
  });
});

describe('global styles: a card of the dashboard (quiz-buzzer-dashboard.html, .dash-card)', () => {
  it('draws the card, its header and its title once for every card', () => {
    const rules = rulesFor(globalStyles, '.dash-card');

    expect(rules['.dash-card']).toEqual({
      display: 'flex',
      'flex-direction': 'column',
      background: 'var(--bg-surface)',
      border: '1px solid var(--border-subtle)',
      'border-radius': '12px',
    });
    expect(rules['.dash-card-header']).toMatchObject({
      display: 'flex',
      'justify-content': 'space-between',
      padding: '16px 20px',
      'border-bottom': '1px solid var(--border-subtle)',
    });
    expect(rules['.dash-card-title']).toMatchObject({ 'font-size': '16px', 'font-weight': '600' });
  });

  it.each(screenSheets)('%s never redefines the card of the dashboard', (_path, sheet) => {
    expect(mentionsOf(sheet, '.dash-card')).toBe(0);
  });
});

describe('screen styles: the blocks of the dashboard take the layout of the mockup (quiz-buzzer-dashboard.html)', () => {
  const sheetOf = (path: string) => withoutComments(new Map(screenSheets).get(path) ?? '');
  const dashboard = sheetOf('features/dashboard/dashboard.scss');

  it.each(['features/dashboard/dashboard.scss', 'features/dashboard/latest-games.scss'])(
    '%s bounds no block: they all reach the edge of the page, like the header',
    (path) => {
      expect(rulesFor(sheetOf(path), '')).not.toEqual({});
      expect(sheetOf(path)).not.toMatch(/max-width:\s*\d+px;/);
    },
  );

  it('sets the latest games on two thirds of the row and the buzzers on the last one', () => {
    expect(dashboard).toContain('grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);');
  });

  it('lights the live metric in cyan', () => {
    const rules = rulesFor(dashboard, '.metric-card.live');

    expect(rules['.metric-card.live']['border-color']).toBe('var(--accent-secondary)');
    expect(rules['.metric-card.live .metric-value']).toEqual({ color: 'var(--accent-secondary)' });
    expect(rules['.metric-card.live .metric-subtitle']).toEqual({ color: 'var(--accent-secondary)', 'font-weight': '600' });
  });
});

describe('global styles: the filter bar of the lists', () => {
  it('lays out the filters on a wrapping row, 12px apart, and sizes their selects to their content', () => {
    expect(rulesFor(globalStyles, '.filter-bar')).toEqual({
      '.filter-bar': {
        display: 'flex',
        'flex-wrap': 'wrap',
        'align-items': 'center',
        gap: '12px',
        'margin-bottom': '20px',
      },
      '.filter-bar select': { width: 'auto', 'min-width': '140px' },
    });
  });

  it('draws the type toggle as a bordered group whose pressed button takes the soft primary accent', () => {
    expect(rulesFor(globalStyles, '.filter-toggle')['.filter-toggle button.active']).toEqual({
      background: 'var(--accent-primary-soft)',
      color: 'var(--accent-primary)',
    });
    expect(rulesFor(globalStyles, '.filter-toggle')['.filter-toggle']).toMatchObject({ display: 'inline-flex', 'border-radius': '8px' });
  });

  it.each(screenSheets)('%s defines neither the filter bar nor the type toggle, nested rules included', (_path, sheet) => {
    expect(mentionsOf(sheet, '.filter-bar')).toBe(0);
    expect(mentionsOf(sheet, '.filter-toggle')).toBe(0);
  });
});
