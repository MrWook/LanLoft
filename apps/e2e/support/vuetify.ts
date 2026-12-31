import type { Locator, Page } from '@playwright/test'
import { itemsPerPage } from '@lan-loft/frontend/apps/frontend/utils/fitsOnFirstPage'
import { de as vuetifyDe } from 'vuetify/locale'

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

// VDataTable shows its rows page by page, so a row past the first page isn't there to be found: this shows all
// `rowCount` rows of the table in `scope` on one page. A table of the frontend shows its footer, which holds the select
// of the page size, only once the rows don't fit on the first page (fitsOnFirstPage). The labels of the footer are
// Vuetify's own, not the frontend's.
export const showAllRows = async (scope: Locator, rowCount: number) => {
  if (rowCount <= itemsPerPage) {
    return
  }
  // waits for the footer, which a table that is still loading its rows doesn't show yet
  await selectOption(
    scope,
    vuetifyDe.dataFooter.itemsPerPageText,
    vuetifyDe.dataFooter.itemsPerPageAll,
  )
}
