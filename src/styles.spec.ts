import globalStyles from './styles.scss' with { loader: 'text' };
import latestGamesStyles from './app/features/dashboard/latest-games.scss' with { loader: 'text' };
import gameCreateStyles from './app/features/games/game-create.scss' with { loader: 'text' };
import gameListStyles from './app/features/games/game-list.scss' with { loader: 'text' };
import gameResultsStyles from './app/features/games/game-results.scss' with { loader: 'text' };
import lobbyStyles from './app/features/lobby/lobby.scss' with { loader: 'text' };
import playStyles from './app/features/pilot/play.scss' with { loader: 'text' };
import soundPanelStyles from './app/features/pilot/sound-panel.scss' with { loader: 'text' };
import questionFormStyles from './app/features/questions/question-form.scss' with {
  loader: 'text',
};
import questionListStyles from './app/features/questions/question-list.scss' with {
  loader: 'text',
};
import quizFormStyles from './app/features/quizzes/quiz-form.scss' with { loader: 'text' };
import quizListStyles from './app/features/quizzes/quiz-list.scss' with { loader: 'text' };
import soundListStyles from './app/features/sounds/sound-list.scss' with { loader: 'text' };
import soundUploadDialogStyles from './app/features/sounds/sound-upload-dialog.scss' with {
  loader: 'text',
};
import themeListStyles from './app/features/themes/theme-list.scss' with { loader: 'text' };
import themeNameDialogStyles from './app/features/themes/theme-name-dialog.scss' with {
  loader: 'text',
};

type Declarations = Record<string, string>;

function rulesFor(sheet: string, className: string): Record<string, Declarations> {
  const rules: Record<string, Declarations> = {};
  const withoutComments = sheet.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, selectorList, body] of withoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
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
  return sheet.replace(/\/\*[\s\S]*?\*\//g, '').split(className).length - 1;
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

describe('screen styles: the secondary button keeps only its local layout', () => {
  it.each([
    ['lobby.scss', lobbyStyles, {}],
    ['sound-panel.scss', soundPanelStyles, {}],
    ['quiz-form.scss', quizFormStyles, {}],
    ['game-list.scss', gameListStyles, {}],
    ['play.scss (BS-5)', playStyles, { '.btn-secondary': { 'margin-top': 'auto' } }],
    [
      'game-create.scss (BS-5)',
      gameCreateStyles,
      {
        '.btn-secondary': {
          display: 'inline-flex',
          'align-items': 'center',
          gap: '8px',
          'align-self': 'flex-start',
        },
      },
    ],
    [
      'latest-games.scss (BS-6)',
      latestGamesStyles,
      { '.btn-secondary': { padding: '6px 14px', 'font-size': '13px' } },
    ],
  ])('%s declares no copy of the secondary button (BS-1)', (_sheet, sheet, expected) => {
    expect(rulesFor(sheet, '.btn-secondary')).toEqual(expected);
  });

  it.each([
    ['lobby.scss', lobbyStyles, 0],
    ['sound-panel.scss', soundPanelStyles, 0],
    ['quiz-form.scss', quizFormStyles, 0],
    ['game-list.scss', gameListStyles, 0],
    ['play.scss (BS-5)', playStyles, 1],
    ['game-create.scss (BS-5)', gameCreateStyles, 1],
    ['latest-games.scss (BS-6)', latestGamesStyles, 1],
  ])(
    '%s names the secondary button nowhere else, nested rules included (BS-1)',
    (_sheet, sheet, localOverrides) => {
      expect(mentionsOf(sheet, '.btn-secondary')).toBe(localOverrides);
    },
  );
});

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
      'textarea.field-input': { resize: 'vertical' },
      '.field-input:focus': {
        'border-color': 'var(--accent-primary)',
        'box-shadow': '0 0 0 3px var(--accent-primary-soft)',
      },
      ".field-input[aria-invalid='true']": { 'border-color': 'var(--semantic-danger)' },
    });
  });

  it('keeps the danger border of an invalid field while it has the focus', () => {
    const sheet = globalStyles.replace(/\/\*[\s\S]*?\*\//g, '');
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

describe('screen styles: the form fields keep only their local layout', () => {
  const fieldClasses = ['.field-label', '.field-input', '.field-error'];

  function fieldRulesOf(sheet: string): Record<string, Declarations> {
    return Object.assign({}, ...fieldClasses.map((className) => rulesFor(sheet, className)));
  }

  function fieldMentionsOf(sheet: string): number {
    return fieldClasses.reduce((total, className) => total + mentionsOf(sheet, className), 0);
  }

  const gameCreateLabelLayout = {
    '.field-label': { display: 'flex', 'align-items': 'center', gap: '10px' },
  };

  it.each([
    ['question-form.scss', questionFormStyles, {}],
    ['quiz-form.scss', quizFormStyles, {}],
    ['theme-name-dialog.scss', themeNameDialogStyles, {}],
    ['sound-upload-dialog.scss', soundUploadDialogStyles, {}],
    ['game-create.scss', gameCreateStyles, gameCreateLabelLayout],
  ])('%s declares no copy of the form fields', (_sheet, sheet, expected) => {
    expect(fieldRulesOf(sheet)).toEqual(expected);
  });

  it.each([
    ['question-form.scss', questionFormStyles, 0],
    ['quiz-form.scss', quizFormStyles, 0],
    ['theme-name-dialog.scss', themeNameDialogStyles, 0],
    ['sound-upload-dialog.scss', soundUploadDialogStyles, 0],
    ['game-create.scss', gameCreateStyles, 1],
  ])(
    '%s names the form fields nowhere else, nested rules included',
    (_sheet, sheet, localOverrides) => {
      expect(fieldMentionsOf(sheet)).toBe(localOverrides);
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
  it.each([
    ['lobby.scss', lobbyStyles],
    ['theme-list.scss', themeListStyles],
    ['quiz-form.scss', quizFormStyles],
    ['quiz-list.scss', quizListStyles],
    ['question-list.scss', questionListStyles],
    ['question-form.scss', questionFormStyles],
    ['sound-list.scss', soundListStyles],
    ['game-results.scss', gameResultsStyles],
    ['game-create.scss', gameCreateStyles],
    ['game-list.scss', gameListStyles],
  ])('%s names the page title nowhere, nested rules included', (_sheet, sheet) => {
    expect(mentionsOf(sheet, '.page-title')).toBe(0);
  });
});
