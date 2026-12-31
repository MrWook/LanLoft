// Labels are taken from the frontend's locale file so wording changes don't break selectors.
// The screenshots go into the English documentation, so the visual seed sets the `language` setting to English
// (seedExampleData.ts), which the app's texts follow, and playwright.visual.config.ts sets the browser locale en-US.
import en from '@lan-loft/frontend/i18n/locales/en.json'

export default en
