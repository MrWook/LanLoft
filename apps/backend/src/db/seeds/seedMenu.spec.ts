import { describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import seedMenu from './seedMenu'

// Records the rows instead of writing them, as only what the seed hands to the database matters here
const seededMenu = async () => {
  const values = vi.fn(
    (_rows: { id: number; titleKey: string; isActive: boolean }[]) => ({
      execute: vi.fn().mockResolvedValue(undefined),
    }),
  )
  const db = { insert: vi.fn(() => ({ values })) }

  await seedMenu(db as unknown as MySql2Database)

  return values.mock.calls[0][0]
}

describe('seedMenu', () => {
  it('should seed every menu entry active', async () => {
    const rows = await seededMenu()

    expect(rows.length).toBeGreaterThan(0)
    expect(rows.filter(({ isActive }) => !isActive)).toEqual([])
  })

  it('should seed the chat entry', async () => {
    const rows = await seededMenu()

    expect(rows).toContainEqual({ id: 45, titleKey: 'chat', isActive: true })
  })

  it('should seed the chat rooms admin entry', async () => {
    const rows = await seededMenu()

    expect(rows).toContainEqual({
      id: 46,
      titleKey: 'chatRooms',
      isActive: true,
    })
  })
})
