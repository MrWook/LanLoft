import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import PollRepository, { type PollDetails } from '../../../db/repository/Poll'
import setupFastify from '../../../../tests/setup/setupFastify'
import editPollRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const poll: PollDetails = {
  id: 3,
  title: 'Next game',
  description: 'Pick one',
  expires: new Date('2019-11-22T14:00:00.000Z'),
  createdAt: new Date('2019-11-22T12:00:00.000Z'),
  multiSelect: false,
  items: [
    { id: 7, pollId: 3, name: 'Quake' },
    { id: 8, pollId: 3, name: 'Unreal' },
  ],
  voters: 0,
}

const body = {
  title: ' Next match ',
  description: 'Pick one ',
  expires: '2019-11-22T15:00:00.000Z',
  multiSelect: true,
  items: [{ id: 7, name: ' Quake 3 ' }, { name: 'Doom' }],
}

const inject = async (payload: object, url = '/poll/3') => {
  const app = await setupFastify()
  app.register(editPollRoute, { prefix: '/poll' })
  return await app.inject({ method: 'PUT', url, payload })
}

describe('PUT /general/poll/:id', () => {
  it('should need a permission and publish the polls topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(editPollRoute, { prefix: '/poll' })

    expect(routes).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'pollEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.POLLS],
        },
      },
    ])
  })

  it('should update the trimmed poll and its items', async () => {
    vi.spyOn(PollRepository.prototype, 'findDetails').mockResolvedValue(poll)
    const updateMock = vi
      .spyOn(PollRepository.prototype, 'update')
      .mockResolvedValue('updated')

    const response = await inject(body)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 3 })
    expect(updateMock).toHaveBeenCalledWith(
      3,
      {
        title: 'Next match',
        description: 'Pick one',
        expires: new Date('2019-11-22T15:00:00.000Z'),
        multiSelect: true,
      },
      [{ id: 7, name: 'Quake 3' }, { name: 'Doom' }],
    )
  })

  it('should answer 404 for an unknown poll', async () => {
    vi.spyOn(PollRepository.prototype, 'findDetails').mockResolvedValue(null)
    const updateMock = vi.spyOn(PollRepository.prototype, 'update')

    const response = await inject(body)

    expect(response.statusCode).toBe(404)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should keep a poll with votes from switching to multiple choice', async () => {
    vi.spyOn(PollRepository.prototype, 'findDetails').mockResolvedValue({
      ...poll,
      voters: 1,
    })
    const updateMock = vi.spyOn(PollRepository.prototype, 'update')

    const response = await inject(body)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('pollMultiSelectLocked')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it.each([
    ['notFound', 404, 'notFound'],
    ['multiSelectLocked', 400, 'pollMultiSelectLocked'],
  ] as const)(
    'should answer %s when the locked poll refuses the update',
    async (result, statusCode, code) => {
      vi.spyOn(PollRepository.prototype, 'findDetails').mockResolvedValue(poll)
      vi.spyOn(PollRepository.prototype, 'update').mockResolvedValue(result)

      const response = await inject(body)

      expect(response.statusCode).toBe(statusCode)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should let a poll with votes change everything else', async () => {
    vi.spyOn(PollRepository.prototype, 'findDetails').mockResolvedValue({
      ...poll,
      voters: 1,
    })
    vi.spyOn(PollRepository.prototype, 'update').mockResolvedValue('updated')

    const response = await inject({ ...body, multiSelect: false })

    expect(response.statusCode).toBe(200)
  })

  it.each([
    ['an item of another poll', [{ id: 99, name: 'Foreign' }, { name: 'A' }]],
    [
      'the same item twice',
      [
        { id: 7, name: 'A' },
        { id: 7, name: 'B' },
      ],
    ],
  ])('should reject %s', async (_name, items) => {
    vi.spyOn(PollRepository.prototype, 'findDetails').mockResolvedValue(poll)
    const updateMock = vi.spyOn(PollRepository.prototype, 'update')

    const response = await inject({ ...body, items })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('paramsInvalid')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should reject less than two items', async () => {
    const findDetailsMock = vi.spyOn(PollRepository.prototype, 'findDetails')

    const response = await inject({ ...body, items: [{ id: 7, name: 'A' }] })

    expect(response.statusCode).toBe(400)
    expect(findDetailsMock).not.toHaveBeenCalled()
  })
})
