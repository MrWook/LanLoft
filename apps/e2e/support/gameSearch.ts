import { type APIRequestContext, expect, type Page } from '@playwright/test'
import type { CreateGameSearchBodySchema } from '@repo/shared/src/api/gaming/gameSearch/createGameSearch.schema'
import { apiUrl } from './api'

export const gameSearchPath = '/gaming/game-search'

// A search of whoever the request is logged in as, e.g. an attendee's `context.request`. A user has at most one open
// or running search, so a test posts as its own attendees and never as the admin.
export const createGameSearch = async (
  request: APIRequestContext,
  body: CreateGameSearchBodySchema,
) => {
  const response = await request.post(apiUrl(gameSearchPath), { data: body })
  expect(response.status()).toBe(200)
  return ((await response.json()) as { id: number }).id
}

// The player of the request joins a search
export const joinGameSearch = async (
  request: APIRequestContext,
  id: number,
) => {
  const response = await request.put(
    apiUrl(`${gameSearchPath}/${id}/players/me`),
  )
  expect(response.status()).toBe(200)
}

// A search on the page by its note, which a test takes from uniqueName()
export const gameSearchCard = (page: Page, note: string) =>
  page.getByTestId('game-search-card').filter({ hasText: note })
