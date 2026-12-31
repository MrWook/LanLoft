import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_TIME_ZONE } from '../../db/repository/Settings'
import readShopSettings from './readShopSettings'

const settingsOf = (values: Record<string, string>) => ({
  findAll: vi.fn(() =>
    Promise.resolve(
      Object.entries(values).map(([name, value]) => ({ name, value })),
    ),
  ),
})

describe('readShopSettings', () => {
  it('falls back to an open shop in the default time zone without any setting', async () => {
    await expect(readShopSettings(settingsOf({}))).resolves.toEqual({
      shopClosed: false,
      shopClosedReason: '',
      shopReopensAt: '',
      shopOpeningHours: '',
      shopOpenNotifiedAt: '',
      timeZone: DEFAULT_TIME_ZONE,
    })
  })

  it('reads every stored value', async () => {
    const settings = settingsOf({
      shopClosed: 'true',
      shopClosedReason: 'Restocking',
      shopReopensAt: '2026-12-30T18:00:00.000Z',
      shopOpeningHours: '[{"day":1,"from":"10:00","until":"22:00"}]',
      shopOpenNotifiedAt: '2026-12-30T10:00:00.000Z',
      timeZone: 'America/New_York',
      lanName: 'Unrelated',
    })

    await expect(readShopSettings(settings)).resolves.toEqual({
      shopClosed: true,
      shopClosedReason: 'Restocking',
      shopReopensAt: '2026-12-30T18:00:00.000Z',
      shopOpeningHours: '[{"day":1,"from":"10:00","until":"22:00"}]',
      shopOpenNotifiedAt: '2026-12-30T10:00:00.000Z',
      timeZone: 'America/New_York',
    })
  })

  it.each(['false', '', 'TRUE', '1'])(
    'treats shopClosed %j as an open shop',
    async (value) => {
      const result = await readShopSettings(settingsOf({ shopClosed: value }))

      expect(result.shopClosed).toBe(false)
    },
  )

  it('reads the settings afresh on every call', async () => {
    const settings = settingsOf({ shopClosed: 'true' })
    await readShopSettings(settings)
    settings.findAll.mockResolvedValueOnce([
      { name: 'shopClosed', value: 'false' },
    ])

    const result = await readShopSettings(settings)

    expect(settings.findAll).toHaveBeenCalledTimes(2)
    expect(result.shopClosed).toBe(false)
  })

  it('passes a failing read on', async () => {
    const settings = settingsOf({})
    settings.findAll.mockRejectedValueOnce(new Error('db down'))

    await expect(readShopSettings(settings)).rejects.toThrow('db down')
  })
})
