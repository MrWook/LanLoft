import { describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import seedSettings from './seedSettings'

// Records the rows instead of writing them, as only what the seed hands to the database matters here
const seededSettings = async () => {
  const values = vi.fn((_rows: { name: string; value: string }[]) => ({
    execute: vi.fn().mockResolvedValue(undefined),
  }))
  const db = { insert: vi.fn(() => ({ values })) }

  await seedSettings(db as unknown as MySql2Database)

  return Object.fromEntries(
    values.mock.calls[0][0].map(({ name, value }) => [name, value]),
  )
}

describe('seedSettings', () => {
  it('should seed the panels and the interval of the big screen', async () => {
    expect(await seededSettings()).toMatchObject({
      screenPanels: 'nowNext,announcement,tournaments,playing',
      screenInterval: '20',
    })
  })

  it('should seed the QR code corner of the big screen as off', async () => {
    expect(await seededSettings()).toMatchObject({ screenQrCorner: 'false' })
  })

  it('should seed the chat groups of teams and game searches as off', async () => {
    expect(await seededSettings()).toMatchObject({ chatFeatureGroups: 'false' })
  })

  it('should seed the tournaments in the timetable as on', async () => {
    expect(await seededSettings()).toMatchObject({
      timetableShowTournaments: 'true',
    })
  })

  it('should seed the announcement room as none', async () => {
    expect(await seededSettings()).toMatchObject({
      announcementsChatRoomId: '',
    })
  })

  it('should seed simulationAvailable as false', async () => {
    expect(await seededSettings()).toMatchObject({
      simulationAvailable: 'false',
    })
  })

  it('should seed the default night from 01:00 to 09:00', async () => {
    expect(await seededSettings()).toMatchObject({
      quietHoursStart: '01:00',
      quietHoursEnd: '09:00',
    })
  })

  it('should seed the shop as open without opening hours', async () => {
    expect(await seededSettings()).toMatchObject({
      shopClosed: 'false',
      shopClosedReason: '',
      shopReopensAt: '',
      shopOpeningHours: '',
      shopOpenNotifiedAt: '',
    })
  })

  it('should seed the default order of the home sections', async () => {
    expect(await seededSettings()).toMatchObject({
      homeSections:
        'nowNext,weekend,firstSteps,gameSearch,tournaments,playing,faq,server,gameInformation,rules',
    })
  })
})
