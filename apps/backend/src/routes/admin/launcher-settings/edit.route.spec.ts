import { describe, expect, it, vi } from 'vitest'
import {
  LAUNCHER_BASE_SETTINGS,
  type LauncherSetting,
} from '@repo/shared/src/api/admin/launcherSettings/launcherSettings.schema'
import LauncherSettingsRepository from '../../../db/repository/LauncherSettings'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import editRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const base: LauncherSetting[] = LAUNCHER_BASE_SETTINGS.map((setting) => ({
  ...setting,
}))

const put = async (payload: readonly object[]) => {
  const app = await setupFastify()
  app.register(editRoute, { prefix: '/admin/launcher-settings' })
  return await app.inject({
    method: 'PUT',
    url: '/admin/launcher-settings',
    payload,
  })
}

describe('PUT /admin/launcher-settings', () => {
  it('should need the edit permission and publish no topic', async () => {
    expect(await routeConfigsOf(editRoute)).toEqual([
      {
        method: 'PUT',
        config: { name: 'launcherSettingsEdit', isPermissionNeeded: true },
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

    const response = await put(body)

    expect(response.statusCode).toBe(200)
    expect(replaceAll).toHaveBeenCalledWith(body)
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
    expect(replaceAll).toHaveBeenCalledWith(base)
    expect(replaceAll.mock.calls[0]?.[0]).not.toContainEqual(
      expect.objectContaining({ key: 'my_key' }),
    )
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
