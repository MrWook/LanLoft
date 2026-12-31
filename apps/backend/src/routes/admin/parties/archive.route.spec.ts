import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import archiveParty from '../../../services/parties/archiveParty'
import PartyArchiveError from '../../../services/parties/PartyArchiveError'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import type LanServerSync from '../../../helper/LanServerSync'
import archiveRoute from './archive.route'

vi.mock('../../../services/parties/archiveParty', () => ({ default: vi.fn() }))

const NEXT_PARTY = {
  name: 'LanLoft 2027',
  start: '2027-03-12',
  end: '2027-03-14',
  acceptOpenMoney: false,
}

const archive = async (
  payload: object,
  lanServerSync: Pick<LanServerSync, 'pause'> | null = null,
  stop: () => Promise<void> = () => Promise.resolve(),
) => {
  const app = await setupFastify()
  app.decorate('partySimulation', { stop } as never)
  app.decorate('lanServerSync', lanServerSync as LanServerSync | null)
  app.register(archiveRoute, { prefix: '/parties' })
  return await app.inject({ method: 'POST', url: '/parties/archive', payload })
}

describe('POST /admin/parties/archive', () => {
  it('needs a permission and publishes every topic the wipe touches', async () => {
    expect(await routeConfigsOf(archiveRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'partiesArchive',
          isPermissionNeeded: true,
          liveUpdateTopics: [
            LiveUpdateTopic.PLAYING,
            LiveUpdateTopic.ORDERS,
            LiveUpdateTopic.SEATING,
            LiveUpdateTopic.TOURNAMENTS,
            LiveUpdateTopic.ANNOUNCEMENTS,
            LiveUpdateTopic.POLLS,
            LiveUpdateTopic.GAME_SEARCH,
            LiveUpdateTopic.TIMETABLE,
            LiveUpdateTopic.FEEDBACK,
            LiveUpdateTopic.BOARD,
            LiveUpdateTopic.DUTY,
            LiveUpdateTopic.HELP_DESK,
            LiveUpdateTopic.FOOD_RUNS,
            LiveUpdateTopic.GAME_SERVERS,
            LiveUpdateTopic.USERS,
            LiveUpdateTopic.ATTENDEES,
            LiveUpdateTopic.SETTINGS,
          ],
        },
      },
    ])
  })

  it('archives and answers with the id of the stored party', async () => {
    vi.mocked(archiveParty).mockResolvedValue(4)

    const response = await archive(NEXT_PARTY)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 4 })
    expect(archiveParty).toHaveBeenCalledWith(
      expect.anything(),
      NEXT_PARTY,
      expect.any(Function),
    )
  })

  // A tick of the lan-server sync that overlapped the wipe would copy the wiped players and sessions back.
  it('archives while the lan-server sync is paused', async () => {
    const events: string[] = []
    const pause = async <T>(work: () => Promise<T>) => {
      events.push('paused')
      const result = await work()
      events.push('resumed')
      return result
    }
    vi.mocked(archiveParty).mockImplementation(() => {
      events.push('archived')
      return Promise.resolve(6)
    })

    const response = await archive(NEXT_PARTY, { pause })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 6 })
    expect(events).toEqual(['paused', 'archived', 'resumed'])
  })

  // A tick that wrote during the wipe would leave simulated rows behind, and the loop would go on with deleted users.
  it('stops the party simulation before the wipe', async () => {
    const events: string[] = []
    vi.mocked(archiveParty).mockImplementation(
      async (_db, _next, beforeWipe) => {
        await beforeWipe?.()
        events.push('archived')
        return 8
      },
    )
    const stop = () => {
      events.push('stopped')
      return Promise.resolve()
    }

    const response = await archive(NEXT_PARTY, null, stop)

    expect(response.statusCode).toBe(200)
    expect(events).toEqual(['stopped', 'archived'])
  })

  it('rejects start after end', async () => {
    vi.mocked(archiveParty).mockClear()

    const response = await archive({ ...NEXT_PARTY, start: '2027-03-20' })

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe(ErrorCodes.paramsInvalid)
    expect(archiveParty).not.toHaveBeenCalled()
  })

  it('accepts a party of one day, which starts the day it ends', async () => {
    vi.mocked(archiveParty).mockResolvedValue(5)
    const oneDay = { ...NEXT_PARTY, start: '2027-03-14' }

    const response = await archive(oneDay)

    expect(response.statusCode).toBe(200)
    expect(archiveParty).toHaveBeenCalledWith(
      expect.anything(),
      oneDay,
      expect.any(Function),
    )
  })

  it.each([ErrorCodes.partyJustArchived, ErrorCodes.partyOpenMoney])(
    'answers a refusal with %s',
    async (code) => {
      vi.mocked(archiveParty).mockRejectedValue(new PartyArchiveError(code))

      const response = await archive(NEXT_PARTY)

      expect(response.statusCode).toBe(400)
      expect(response.json().code).toBe(code)
    },
  )

  it('answers another failure with 500', async () => {
    vi.mocked(archiveParty).mockRejectedValue(new Error('lost the connection'))

    const response = await archive(NEXT_PARTY)

    expect(response.statusCode).toBe(500)
  })
})
