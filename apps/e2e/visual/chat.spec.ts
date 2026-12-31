import { expect, type Page, test } from '@playwright/test'
import { waitForHydration } from '../support/nuxt'
import { visual } from './env'
import en from './i18n'

// The chat of apps/backend/tests/visual/seedExampleData.ts as the admin sees it: the room of the seed, whose second
// chat message is by orga, whom the admin blocked, and a chat group with a reply and reactions. The admin has read
// everything, so no unread badge draws on the page.
const labels = en.pages.chat

test.beforeEach(async ({ page }) => {
  // the frontend server runs with the same time, see fixedClock.mts
  await page.clock.setFixedTime(visual.fixedTime)
})

// A phone shows the list of the conversations first, the desktop shows the open one next to it
const openConversation = async (page: Page, name: string) => {
  await page.goto('/general/chat')
  await waitForHydration(page)
  await page
    .locator('[data-testid^="chat-conversation-"]')
    .filter({ hasText: name })
    .click()
  await expect(page.getByTestId('chat-conversation')).toBeVisible()
}

test('the chat room with a collapsed blocked message looks as before', async ({
  page,
}) => {
  await openConversation(page, 'general')
  await expect(page.getByTestId('chat-message')).toHaveCount(3)
  await expect(page.getByTestId('chat-message-blocked')).toContainText(
    labels.blockedMessage,
  )

  await expect(page).toHaveScreenshot(['pages', 'chat-room.png'], {
    fullPage: true,
  })
})

test('the chat group with a reply and reactions looks as before', async ({
  page,
}) => {
  await openConversation(page, 'Rocket League night')
  await expect(page.getByTestId('chat-message')).toHaveCount(3)
  await expect(page.getByTestId('chat-message-quote')).toHaveCount(1)
  await expect(page.getByTestId('chat-reaction')).toHaveCount(2)

  await expect(page).toHaveScreenshot(['pages', 'chat-group.png'], {
    fullPage: true,
  })
})
