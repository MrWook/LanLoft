import { beforeEach, describe, expect, it, vi } from 'vitest'
import type SettingsRepository from '../../db/repository/Settings'
import readRepeat from './readRepeat'

describe('readRepeat', () => {
  const findAll = vi.fn<SettingsRepository['findAll']>()
  const settings = { findAll }
  const errors = {
    invalid: () => new Error('invalid'),
    noEnd: () => new Error('noEnd'),
  }
  const sendAt = new Date('2030-01-01T12:00:00.000Z')

  beforeEach(() => {
    findAll.mockReset()
    findAll.mockResolvedValue([])
  })

  it('should give null for an announcement that is sent once', async () => {
    const repeat = await readRepeat(settings, { sendAt }, errors)

    expect(repeat).toBeNull()
    expect(findAll).not.toHaveBeenCalled()
  })

  it('should give the repeat with its own end without reading the party', async () => {
    const repeat = await readRepeat(
      settings,
      { sendAt, repeatEveryHours: 6, repeatUntil: '2030-01-03T12:00:00.000Z' },
      errors,
    )

    expect(repeat).toEqual({
      repeatEveryHours: 6,
      repeatUntil: new Date('2030-01-03T12:00:00.000Z'),
    })
    expect(findAll).not.toHaveBeenCalled()
  })

  it('should refuse an end before the first send', async () => {
    await expect(
      readRepeat(
        settings,
        {
          sendAt,
          repeatEveryHours: 6,
          repeatUntil: '2029-01-01T00:00:00.000Z',
        },
        errors,
      ),
    ).rejects.toThrow('invalid')
  })

  it('should look for the end of the party when the repeat has none', async () => {
    await expect(
      readRepeat(settings, { sendAt, repeatEveryHours: 6 }, errors),
    ).rejects.toThrow('noEnd')
    expect(findAll).toHaveBeenCalledOnce()
  })
})
