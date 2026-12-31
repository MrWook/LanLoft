import { type APIRequestContext, expect } from '@playwright/test'
import { apiUrl } from './api'

// The backend identifies a machine by a hash over its hardware fields, so a fixed id per test keeps reporting the
// same machine and reruns update its playing record instead of adding new ones
export const etiMachine = (id: string) => ({
  macaddr1: `e2e-${id}`,
  board_manufacturer: 'e2e',
  baseboard: 'e2e',
  system_product_name: 'e2e',
  bios_release: 'e2e',
  cpu: 'e2e',
  windows_edition: 'e2e',
  player_name: `e2e-${id}`,
})

export type EtiMachine = ReturnType<typeof etiMachine>

// Reports like the ETI client on an attendee's machine; without a game the machine is no longer listed as playing
export const reportPlaying = async (
  request: APIRequestContext,
  machine: EtiMachine,
  etiGameId = '',
) => {
  const response = await request.get(apiUrl('/gaming/playing/eti'), {
    params: { ...machine, current_game: etiGameId },
  })
  expect(response.status()).toBe(200)
}
