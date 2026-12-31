import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import archiveParty from '../../../services/parties/archiveParty'
import PartyArchiveError from '../../../services/parties/PartyArchiveError'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import type LanServerSync from '../../../helper/LanServerSync'
import LiveUpdatesService from '../../../services/LiveUpdates'
import {
  findPartyTextImagePaths,
  removeUnusedMarkupImages,
} from '../../../services/markup/markupImages'
import archiveRoute from './archive.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

vi.mock('../../../services/parties/archiveParty', () => ({ default: vi.fn() }))
vi.mock('../../../services/markup/markupImages', () => ({
  findPartyTextImagePaths: vi.fn(),
  removeUnusedMarkupImages: vi.fn(),
}))

const NO_CARRY_OVER = {
  carriedOver: { timetable: 0, dutyShifts: 0, dutySeries: 0 },
  leftOut: [],
}

const removeFile = vi.fn<(storedPath: string) => Promise<void>>()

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
  events: string[] = [],
  liveUpdates = new LiveUpdatesService(),
) => {
  const app = await setupFastify()
  app.decorate('liveUpdates', liveUpdates)
  app.decorate('removeFile', removeFile)
  const suspend = async <T>(
    work: (stopSimulation: () => Promise<void>) => Promise<T>,
  ) => {
    events.push('suspended')
    try {
      return await work(stop)
    } finally {
      events.push('released')
    }
  }
  app.decorate('partySimulation', { suspend } as never)
  app.decorate('lanServerSync', lanServerSync as LanServerSync | null)
  app.register(archiveRoute, { prefix: '/parties' })
  return await app.inject({ method: 'POST', url: '/parties/archive', payload })
}

describe('POST /admin/parties/archive', () => {
  beforeEach(() => {
    vi.mocked(findPartyTextImagePaths).mockResolvedValue([])
  })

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
            LiveUpdateTopic.SPONSORS,
            LiveUpdateTopic.DOWNLOADS,
            LiveUpdateTopic.SCREEN_PANELS,
          ],
        },
      },
    ])
  })

  it('archives and answers with the id of the stored party', async () => {
    vi.mocked(archiveParty).mockResolvedValue({ id: 4, ...NO_CARRY_OVER })

    const response = await archive(NEXT_PARTY)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 4, ...NO_CARRY_OVER })
    expect(archiveParty).toHaveBeenCalledWith(
      expect.anything(),
      NEXT_PARTY,
      expect.any(Function),
      expect.any(Function),
    )
  })

  it('ends every do not disturb once the archive committed', async () => {
    vi.mocked(archiveParty).mockResolvedValue({ id: 4, ...NO_CARRY_OVER })
    const liveUpdates = new LiveUpdatesService()
    const clear = vi.spyOn(liveUpdates, 'clearDoNotDisturb')

    await archive(NEXT_PARTY, null, undefined, undefined, liveUpdates)

    expect(clear).toHaveBeenCalledTimes(1)
  })

  it('answers what the next party took over and what it left out', async () => {
    vi.mocked(archiveParty).mockResolvedValue({
      id: 4,
      carriedOver: { timetable: 2, dutyShifts: 1, dutySeries: 0 },
      leftOut: [
        {
          kind: 'timetable',
          title: 'Sunday brunch',
          start: new Date('2027-03-15T09:00:00.000Z'),
          count: 1,
        },
      ],
    })

    const response = await archive(NEXT_PARTY)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      id: 4,
      carriedOver: { timetable: 2, dutyShifts: 1, dutySeries: 0 },
      leftOut: [
        {
          kind: 'timetable',
          title: 'Sunday brunch',
          start: '2027-03-15T09:00:00.000Z',
          count: 1,
        },
      ],
    })
  })

  it('removes the files of the pictures once the archive committed', async () => {
    vi.mocked(archiveParty).mockImplementation(
      async (_db, _next, _beforeWipe, onImagesWiped) => {
        onImagesWiped?.(['/.private/help-desk/a.png'])
        return await Promise.resolve({ id: 4, ...NO_CARRY_OVER })
      },
    )
    removeFile.mockResolvedValue(undefined)

    const response = await archive(NEXT_PARTY)

    expect(response.statusCode).toBe(200)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith(
      '/.private/help-desk/a.png',
    )
  })

  it('keeps the files of the pictures when the archive fails', async () => {
    vi.mocked(archiveParty).mockImplementation(
      async (_db, _next, _beforeWipe, onImagesWiped) => {
        onImagesWiped?.(['/.private/help-desk/a.png'])
        return await Promise.reject(new Error('rolled back'))
      },
    )
    removeFile.mockClear()

    const response = await archive(NEXT_PARTY)

    expect(response.statusCode).toBe(500)
    expect(removeFile).not.toHaveBeenCalled()
  })

  it('removes the images pasted into the wiped texts once the archive committed', async () => {
    vi.mocked(findPartyTextImagePaths).mockResolvedValue(['/images/a.png'])
    vi.mocked(archiveParty).mockResolvedValue({ id: 4, ...NO_CARRY_OVER })

    const response = await archive(NEXT_PARTY)

    expect(response.statusCode).toBe(200)
    expect(removeUnusedMarkupImages).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      ['/images/a.png'],
    )
  })

  it('keeps the images of the texts when the archive fails', async () => {
    vi.mocked(findPartyTextImagePaths).mockResolvedValue(['/images/a.png'])
    vi.mocked(archiveParty).mockRejectedValue(new Error('rolled back'))

    const response = await archive(NEXT_PARTY)

    expect(response.statusCode).toBe(500)
    expect(removeUnusedMarkupImages).not.toHaveBeenCalled()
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
      return Promise.resolve({ id: 6, ...NO_CARRY_OVER })
    })

    const response = await archive(NEXT_PARTY, { pause })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 6, ...NO_CARRY_OVER })
    expect(events).toEqual(['paused', 'archived', 'resumed'])
  })

  // A tick that wrote during the wipe would leave simulated rows behind, and the loop would go on with deleted users;
  // a start before the commit would build on them, so the archive holds the simulation until it is done.
  it('suspends the party simulation and stops it before the wipe', async () => {
    const events: string[] = []
    vi.mocked(archiveParty).mockImplementation(
      async (_db, _next, beforeWipe) => {
        await beforeWipe?.()
        events.push('archived')
        return { id: 8, ...NO_CARRY_OVER }
      },
    )
    const stop = () => {
      events.push('stopped')
      return Promise.resolve()
    }

    const response = await archive(NEXT_PARTY, null, stop, events)

    expect(response.statusCode).toBe(200)
    expect(events).toEqual(['suspended', 'stopped', 'archived', 'released'])
  })

  // The wipe deleted the chat groups and direct messages and emptied the chat rooms, which no topic stands for.
  it('tells the open chats about the archive once it committed', async () => {
    const liveUpdates = new LiveUpdatesService()
    const holdersMock = vi.spyOn(liveUpdates, 'sendToHolders')
    const events: string[] = []
    holdersMock.mockImplementation(() => {
      events.push('told')
    })
    vi.mocked(archiveParty).mockImplementation(async () => {
      events.push('archived')
      return Promise.resolve({ id: 6, ...NO_CARRY_OVER })
    })

    const response = await archive(
      NEXT_PARTY,
      null,
      () => Promise.resolve(),
      events,
      liveUpdates,
    )

    expect(response.statusCode).toBe(200)
    expect(holdersMock).toHaveBeenCalledExactlyOnceWith('chatList', {
      kind: 'party.archived',
    })
    expect(events).toEqual(['suspended', 'archived', 'released', 'told'])
  })

  it('tells the chats nothing when the archive failed', async () => {
    const liveUpdates = new LiveUpdatesService()
    const holdersMock = vi.spyOn(liveUpdates, 'sendToHolders')
    vi.mocked(archiveParty).mockRejectedValue(
      new PartyArchiveError(ErrorCodes.partyOpenMoney),
    )

    const response = await archive(
      NEXT_PARTY,
      null,
      () => Promise.resolve(),
      [],
      liveUpdates,
    )

    expect(response.statusCode).toBe(400)
    expect(holdersMock).not.toHaveBeenCalled()
  })

  it('rejects start after end', async () => {
    vi.mocked(archiveParty).mockClear()

    const response = await archive({ ...NEXT_PARTY, start: '2027-03-20' })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.paramsInvalid)
    expect(archiveParty).not.toHaveBeenCalled()
  })

  it('accepts a party of one day, which starts the day it ends', async () => {
    vi.mocked(archiveParty).mockResolvedValue({ id: 5, ...NO_CARRY_OVER })
    const oneDay = { ...NEXT_PARTY, start: '2027-03-14' }

    const response = await archive(oneDay)

    expect(response.statusCode).toBe(200)
    expect(archiveParty).toHaveBeenCalledWith(
      expect.anything(),
      oneDay,
      expect.any(Function),
      expect.any(Function),
    )
  })

  it.each([ErrorCodes.partyJustArchived, ErrorCodes.partyOpenMoney])(
    'answers a refusal with %s',
    async (code) => {
      vi.mocked(archiveParty).mockRejectedValue(new PartyArchiveError(code))

      const response = await archive(NEXT_PARTY)

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('answers another failure with 500', async () => {
    vi.mocked(archiveParty).mockRejectedValue(new Error('lost the connection'))

    const response = await archive(NEXT_PARTY)

    expect(response.statusCode).toBe(500)
  })
})
