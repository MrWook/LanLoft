import type { Locator, Page } from '@playwright/test'

// Cards (LayoutWidget) are identified by their header title, e.g. a download or a game on the playing page
export const widgetByTitle = (page: Page, title: string) =>
  page.getByTestId('layout-widget').filter({
    has: page
      .getByTestId('widget-header-text')
      .getByText(title, { exact: true }),
  })

// Options of selects are rendered in an overlay outside of the field (and of a dialog containing it)
const clickOption = async (page: Page, option?: string) => {
  const options = page.getByRole('option')
  await (
    option ? options.getByText(option, { exact: true }) : options.first()
  ).click()
}

// VSelect, a combobox named by its label. Without an option the first one is picked.
export const selectOption = async (
  scope: Locator,
  label: string,
  option?: string,
) => {
  // Vuetify lays the selection display over the input so it can't be clicked, the keyboard opens the menu as well
  await scope.getByRole('combobox', { name: label }).press('Enter')
  await clickOption(scope.page(), option)
}

// VAutocomplete/VCombobox, their options are virtualized so typing is needed to render options further down the list
export const typeOption = async (field: Locator, option: string) => {
  await field.fill(option)
  await clickOption(field.page(), option)
}
