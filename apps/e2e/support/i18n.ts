// Labels are taken from the frontend's locale file so wording changes don't break selectors.
// The suite runs in German: tests/auth.setup.ts sets the party's language, playwright.config.ts the browser locale.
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
