import type { Page } from '@playwright/test'

// A poll on /general/poll by its title. Its card is a LayoutWidget with a test id of its own, so widgetByTitle
// (support/vuetify.ts) does not find it.
export const pollCard = (page: Page, title: string) =>
  page.getByTestId('poll-card').filter({
    has: page
      .getByTestId('widget-header-text')
      .getByText(title, { exact: true }),
  })
