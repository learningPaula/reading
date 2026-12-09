import { appConfig } from './app.config';

/** index.html placeholders, filled at dev and build time from the single app config. */
export const HTML_PLACEHOLDERS: Readonly<Record<string, string>> = {
  '%APP_NAME%': appConfig.name,
  '%APP_SHORT_NAME%': appConfig.shortName,
  '%APP_DESCRIPTION%': appConfig.description,
  '%THEME_COLOR%': appConfig.colors.theme,
};

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function fillHtmlPlaceholders(
  html: string,
  values: Readonly<Record<string, string>> = HTML_PLACEHOLDERS,
): string {
  let result = html;
  for (const [placeholder, value] of Object.entries(values)) {
    result = result.replaceAll(placeholder, escapeHtml(value));
  }
  const leftover = /%(?:APP_[A-Z_]+|THEME_COLOR)%/.exec(result);
  if (leftover) throw new Error(`index.html: unknown placeholder ${leftover[0]}`);
  return result;
}
