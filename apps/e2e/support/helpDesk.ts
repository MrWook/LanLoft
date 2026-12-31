import { type APIRequestContext, expect, type Locator } from '@playwright/test'
import type { CreateHelpDeskTicketBodySchema } from '@repo/shared/src/api/general/helpDesk/createHelpDeskTicket.schema'
import { apiUrl } from './api'

export const helpDeskPath = '/general/help-desk'

// A ticket of whoever the request is logged in as, e.g. an attendee's `context.request`. An asker holds three open
// tickets at most and the route is rate limited, so a test asks as its own attendees and never as the admin.
export const createHelpDeskTicket = async (
  request: APIRequestContext,
  body: CreateHelpDeskTicketBodySchema,
) => {
  // the route takes multipart for the optional picture, a ticket without one sends only the fields
  const response = await request.post(apiUrl(helpDeskPath), {
    multipart: { ...body },
  })
  expect(response.status()).toBe(200)
}

// A ticket in a list of the page (`help-desk-mine` or `help-desk-queue`) by its text, which a test takes from
// uniqueName(): the queue of a shared environment holds the tickets of other tests as well
export const helpDeskTicket = (section: Locator, text: string) =>
  section.getByTestId('help-desk-ticket').filter({ hasText: text })
