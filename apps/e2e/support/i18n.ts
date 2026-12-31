// Labels are taken from the frontend's locale file so wording changes don't break selectors.
// German is the frontend's default locale and the browser locale configured in playwright.config.ts.
import de from '@lan-loft/frontend/i18n/locales/de.json'

export default de

// A label whose placeholders, like `{count}`, stand for whatever the page fills in
export const labelPattern = (label: string): RegExp =>
  new RegExp(
    label
      .split(/\{\w+\}/)
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('.+'),
  )
