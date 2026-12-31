import { afterEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import SettingsRepository from '../../../db/repository/Settings'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import type ShopReopener from '../../../helper/ShopReopener'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import counterOpenRoute from './counterOpen.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const NOW = new Date('2026-11-20T12:00:00.000Z')
const REOPENS_AT = '2026-11-20T13:00:00.000Z'

const setup = () => {
  const rearm = vi.fn().mockResolvedValue(undefined)
  const announceReopening = vi.fn().mockResolvedValue(undefined)
  const update = vi
    .spyOn(SettingsRepository.prototype, 'update')
    .mockResolvedValue(undefined)
  const change = vi.spyOn(SettingsRepository.prototype, 'change')
  const put = async (body: object) =>
    await injectAs(
      counterOpenRoute,
      { method: 'PUT', url: '/tournaments/counter/open', payload: body },
      undefined,
      undefined,
      (app) => {
        app.decorate('shopReopener', {
          rearm,
          announceReopening,
        } as unknown as ShopReopener)
        // the transaction hands the callback a stand-in, as update is mocked on the repository
        Object.assign(app.db, {
          transaction: (callback: (transaction: object) => Promise<void>) =>
            callback({}),
        })
      },
    )
  return { rearm, announceReopening, update, change, put }
}

describe('PUT /admin/orders/counter/open', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should need the sell permission and publish the orders and settings topics', async () => {
    expect(await routeConfigsOf(counterOpenRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'ordersAdminSell',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS, LiveUpdateTopic.SETTINGS],
        },
      },
    ])
  })

  it('closes the shop with a reason and a time', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const { rearm, update, put } = setup()

    const response = await put({
      isClosed: true,
      reason: ' Fryer broken ',
      reopensAt: REOPENS_AT,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      isClosed: true,
      reason: 'Fryer broken',
      reopensAt: REOPENS_AT,
    })
    expect(update).toHaveBeenCalledWith('shopClosed', 'true')
    expect(update).toHaveBeenCalledWith('shopClosedReason', 'Fryer broken')
    expect(update).toHaveBeenCalledWith('shopReopensAt', REOPENS_AT)
    expect(rearm).toHaveBeenCalledOnce()
  })

  it('closes the shop without a time', async () => {
    const { update, put } = setup()

    const response = await put({ isClosed: true, reason: '', reopensAt: null })

    expect(response.json()).toEqual({
      isClosed: true,
      reason: '',
      reopensAt: null,
    })
    expect(update).toHaveBeenCalledWith('shopReopensAt', '')
  })

  it('refuses a reopening time in the past', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const { update, put } = setup()

    const response = await put({
      isClosed: true,
      reason: 'x',
      reopensAt: '2026-11-20T11:00:00.000Z',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.shopReopensInPast)
    expect(update).not.toHaveBeenCalled()
  })

  it('refuses a reason that is too long', async () => {
    const { update, put } = setup()

    const response = await put({
      isClosed: true,
      reason: 'x'.repeat(201),
      reopensAt: null,
    })

    expect(response.statusCode).toBe(400)
    expect(update).not.toHaveBeenCalled()
  })

  it('notifies ORDERS when the switch reopens', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const { rearm, announceReopening, update, change, put } = setup()
    change.mockResolvedValue(true)

    const response = await put({
      isClosed: false,
      reason: 'ignored',
      reopensAt: REOPENS_AT,
    })

    expect(response.json()).toEqual({
      isClosed: false,
      reason: '',
      reopensAt: null,
    })
    expect(change).toHaveBeenCalledWith('shopClosed', 'false')
    expect(update).toHaveBeenCalledWith('shopReopensAt', '')
    expect(announceReopening).toHaveBeenCalledExactlyOnceWith(NOW, NOW)
    expect(rearm).toHaveBeenCalledOnce()
  })

  it('does not announce when the shop was open already', async () => {
    const { announceReopening, change, put } = setup()
    change.mockResolvedValue(false)

    const response = await put({
      isClosed: false,
      reason: '',
      reopensAt: null,
    })

    expect(response.statusCode).toBe(200)
    expect(announceReopening).not.toHaveBeenCalled()
  })

  it('answers 200 and re-arms when the announcement fails', async () => {
    const { rearm, announceReopening, change, put } = setup()
    change.mockResolvedValue(true)
    announceReopening.mockRejectedValue(new Error('push down'))

    const response = await put({
      isClosed: false,
      reason: '',
      reopensAt: null,
    })

    expect(response.statusCode).toBe(200)
    expect(rearm).toHaveBeenCalledOnce()
  })
})
