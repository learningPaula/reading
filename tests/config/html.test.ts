import { describe, expect, it } from 'vitest';
import { appConfig } from '../../src/config/app.config';
import { fillHtmlPlaceholders } from '../../src/config/html';

describe('fillHtmlPlaceholders', () => {
  it('fills index.html placeholders from the single app config', () => {
    const html = fillHtmlPlaceholders(
      '<title>%APP_NAME%</title><meta content="%APP_SHORT_NAME%"><meta content="%APP_DESCRIPTION%"><meta content="%THEME_COLOR%">',
    );
    expect(html).toBe(
      `<title>${appConfig.name}</title><meta content="${appConfig.shortName}"><meta content="${appConfig.description}"><meta content="${appConfig.colors.theme}">`,
    );
  });

  it('escapes values for HTML attributes', () => {
    expect(
      fillHtmlPlaceholders('<meta content="%APP_NAME%">', { '%APP_NAME%': 'A "B" <C> & D' }),
    ).toBe('<meta content="A &quot;B&quot; &lt;C&gt; &amp; D">');
  });

  it('fails the build on an unknown placeholder', () => {
    expect(() => fillHtmlPlaceholders('<title>%APP_TITEL%</title>')).toThrow(/%APP_TITEL%/);
  });
});
