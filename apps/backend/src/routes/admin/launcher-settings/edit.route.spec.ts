import { describe, expect, it, vi } from 'vitest'
import {
  LAUNCHER_BASE_SETTINGS,
  type LauncherSetting,
} from '@repo/shared/src/api/admin/launcherSettings/launcherSettings.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import LauncherSettingsChangedError from '../../../services/launcherSettings/LauncherSettingsChangedError'
import LauncherSettingsRepository from '../../../db/repository/LauncherSettings'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import editRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const base: LauncherSetting[] = LAUNCHER_BASE_SETTINGS.map((setting) => ({
  ...setting,
}))

const put = async (
  settings: readonly object[],
  loaded: readonly object[] = base,
) => {
  const app = await setupFastify()
  app.register(editRoute, { prefix: '/admin/launcher-settings' })
  return await app.inject({
    method: 'PUT',
    url: '/admin/launcher-settings',
    payload: { settings, loaded },
  })
}

describe('PUT /admin/launcher-settings', () => {
  it('should need the edit permission and publish its topic', async () => {
    expect(await routeConfigsOf(editRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'launcherSettingsEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.LAUNCHER_SETTINGS],
        },
      },
    ])
  })

  it('replaces the list and answers the saved one', async () => {
    const body = [...base, { key: 'my_key', value: 'x' }]
    const replaceAll = vi
      .spyOn(LauncherSettingsRepository.prototype, 'replaceAll')
      .mockResolvedValue()
    const findAll = vi
      .spyOn(LauncherSettingsRepository.prototype, 'findAll')
      .mockResolvedValue(body)

    const response = await put(body, base)

    expect(response.statusCode).toBe(200)
    expect(replaceAll).toHaveBeenCalledWith(body, base)
    expect(findAll).toHaveBeenCalled()
    expect(response.json()).toEqual(body)
  })

  it('deletes a key left out of the body', async () => {
    const replaceAll = vi
      .spyOn(LauncherSettingsRepository.prototype, 'replaceAll')
      .mockResolvedValue()
    vi.spyOn(LauncherSettingsRepository.prototype, 'findAll').mockResolvedValue(
      [...base, { key: 'my_key', value: 'x' }],
    )

    const response = await put(base)

    expect(response.statusCode).toBe(200)
    expect(replaceAll).toHaveBeenCalledWith(base, base)
    expect(replaceAll.mock.calls[0]?.[0]).not.toContainEqual(
      expect.objectContaining({ key: 'my_key' }),
    )
  })

  it('answers 409 when the list changed since it was loaded', async () => {
    vi.spyOn(
      LauncherSettingsRepository.prototype,
      'replaceAll',
    ).mockRejectedValue(new LauncherSettingsChangedError())

    const response = await put(base)

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.launcherSettingsChanged,
    )
  })

  it('takes exactly 200 entries and refuses 201', async () => {
    const replaceAll = vi
      .spyOn(LauncherSettingsRepository.prototype, 'replaceAll')
      .mockResolvedValue()
    vi.spyOn(LauncherSettingsRepository.prototype, 'findAll').mockResolvedValue(
      [],
    )
    const entries = (count: number) => [
      ...base,
      ...Array.from({ length: count - base.length }, (_, index) => ({
        key: `key_${index}`,
        value: 'x',
      })),
    ]

    expect((await put(entries(200))).statusCode).toBe(200)
    expect(replaceAll).toHaveBeenCalledOnce()
    expect((await put(entries(201))).statusCode).toBe(400)
    expect((await put(base, entries(201))).statusCode).toBe(400)
    expect(replaceAll).toHaveBeenCalledOnce()
  })

  it('refuses a key twice', async () => {
    const replaceAll = vi.spyOn(
      LauncherSettingsRepository.prototype,
      'replaceAll',
    )

    const response = await put([...base, { key: 'lan_title', value: 'again' }])

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.launcherSettingDuplicateKey,
    )
    expect(replaceAll).not.toHaveBeenCalled()
  })

  it('refuses a body without a base key', async () => {
    const replaceAll = vi.spyOn(
      LauncherSettingsRepository.prototype,
      'replaceAll',
    )

    const response = await put(base.filter(({ key }) => key !== 'stats_url'))

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.launcherSettingBaseKeyMissing,
    )
    expect(replaceAll).not.toHaveBeenCalled()
  })

  it.each(['a\nb', 'a{b', 'a}b', 'a\rb'])(
    'refuses the value %j',
    async (value) => {
      const replaceAll = vi.spyOn(
        LauncherSettingsRepository.prototype,
        'replaceAll',
      )

      const response = await put([...base, { key: 'my_key', value }])

      expect(response.statusCode).toBe(400)
      expect(replaceAll).not.toHaveBeenCalled()
    },
  )

  it.each(['Stats', 'stats-url', '', 'x'.repeat(65)])(
    'refuses the key %j',
    async (key) => {
      const replaceAll = vi.spyOn(
        LauncherSettingsRepository.prototype,
        'replaceAll',
      )

      const response = await put([...base, { key, value: 'x' }])

      expect(response.statusCode).toBe(400)
      expect(replaceAll).not.toHaveBeenCalled()
    },
  )
})
