import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  editSettingsBodySchema,
  editSettingsPayloadSchema,
} from '@repo/shared/src/api/admin/settings/editSettings.schema'
import {
  customPanelId,
  HOME_SECTIONS,
  isCustomPanel,
  openingHoursOverlap,
  parseOpeningHours,
} from '@repo/shared/src/api/admin/settings/settingsTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import SettingsRepository from '../../../db/repository/Settings'
import ScreenPanelsRepository from '../../../db/repository/ScreenPanels'
import saveSettings from '../../../services/settings/saveSettings'

// the zones Intl knows, the frontend formats every date in this one
const isTimeZone = (timeZone: string) => {
  try {
    Intl.DateTimeFormat('en-US', { timeZone })
    return true
  } catch {
    return false
  }
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit settings',
    tags: ['settings'],
    body: editSettingsBodySchema,
    response: {
      200: editSettingsPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'settingsEdit',
        liveUpdateTopics: [LiveUpdateTopic.SETTINGS],
      },
    },
    async (request) => {
      const { timeZone } = request.body.settings
      if (timeZone !== undefined && !isTimeZone(timeZone)) {
        throw fastify.customErrors.settingsTimeZoneInvalid({
          origin: 'settingsEdit',
        })
      }

      const settingsRepository = new SettingsRepository(fastify.db)
      // A key the body leaves out keeps its stored value, so the checks below look at what the settings will hold
      const valueAfterSave = async (
        name:
          'quietHoursStart' | 'quietHoursEnd' | 'lanPartyStart' | 'lanPartyEnd',
      ) => {
        const sent = request.body.settings[name]
        if (sent !== undefined) {
          return sent
        }
        return (await settingsRepository.findValue(name)) ?? ''
      }

      // With one time only there would silently be no night, so both are saved or none; an empty time is no time.
      const { quietHoursStart, quietHoursEnd } = request.body.settings
      if (quietHoursStart !== undefined || quietHoursEnd !== undefined) {
        const hasStart = (await valueAfterSave('quietHoursStart')) !== ''
        const hasEnd = (await valueAfterSave('quietHoursEnd')) !== ''
        if (hasStart !== hasEnd) {
          throw fastify.customErrors.settingsQuietHoursInvalid({
            origin: 'settingsEdit',
          })
        }
      }

      // A default order that misses or doubles a section would leave it off the home page of everyone who follows it.
      const { homeSections } = request.body.settings
      if (homeSections !== undefined) {
        const sent = homeSections.split(',')
        const isComplete =
          sent.length === HOME_SECTIONS.length &&
          HOME_SECTIONS.every((section) => sent.includes(section))
        if (!isComplete) {
          throw fastify.customErrors.settingsHomeSectionsInvalid({
            origin: 'settingsEdit',
          })
        }
      }

      // Announcements are posted into this room as their author, so only a room that is read-only can hold them. The
      // page sends every setting with each save, so only a room that differs from the stored one is checked: a stale
      // tab or a race must not refuse every other change.
      const { announcementsChatRoomId } = request.body.settings
      const storedRoomId = await (announcementsChatRoomId
        ? settingsRepository.findValue('announcementsChatRoomId')
        : undefined)
      if (announcementsChatRoomId && announcementsChatRoomId !== storedRoomId) {
        const rooms = await new ChatConversationsRepository(
          fastify.db,
        ).findRooms()
        const room = rooms.find(
          (candidate) => candidate.id === Number(announcementsChatRoomId),
        )
        if (!room?.isReadOnly) {
          throw fastify.customErrors.settingsAnnouncementsRoomInvalid({
            origin: 'settingsEdit',
          })
        }
      }

      // The days come as yyyy-MM-dd or as midnight UTC, whose first ten characters compare as text the way the days
      // compare; a party of one day starts and ends on the same day, like the archive takes it.
      const { lanPartyStart, lanPartyEnd } = request.body.settings
      if (lanPartyStart !== undefined || lanPartyEnd !== undefined) {
        const start = (await valueAfterSave('lanPartyStart')).slice(0, 10)
        const end = (await valueAfterSave('lanPartyEnd')).slice(0, 10)
        if (start !== '' && end !== '' && start > end) {
          throw fastify.customErrors.settingsPartyDatesInvalid({
            origin: 'settingsEdit',
          })
        }
      }

      const { shopOpeningHours } = request.body.settings
      if (
        shopOpeningHours !== undefined &&
        openingHoursOverlap(parseOpeningHours(shopOpeningHours))
      ) {
        throw fastify.customErrors.shopOpeningHoursOverlap({
          origin: 'settingsEdit',
        })
      }

      // A panel deleted in another tab must not stay named in the setting, where the screen would wait for it. The id is
      // read as a number, so custom:007 names panel 7, and 0 names no panel.
      const { screenPanels } = request.body.settings
      if (screenPanels !== undefined) {
        const customIds = screenPanels
          .split(',')
          .filter(isCustomPanel)
          .map(customPanelId)
        if (customIds.length) {
          const existing = await new ScreenPanelsRepository(
            fastify.db,
          ).existingIds(customIds)
          if (customIds.some((id) => !existing.includes(id))) {
            throw fastify.customErrors.screenPanelUnknownInSetting({
              origin: 'settingsEdit',
            })
          }
        }
      }

      // The page sends the token with every save, so only another one than stored is news to the poll.
      const sentToken = request.body.settings.gameServerPollAgentToken
      const storedToken = await (sentToken === undefined
        ? undefined
        : settingsRepository
            .findValue('gameServerPollAgentToken')
            .then((value) => value ?? ''))

      // the schema coerced the interval to a number, the table stores every value as text
      const settings = Object.fromEntries(
        Object.entries(request.body.settings).map(([name, value]) => [
          name,
          String(value),
        ]),
      )
      await saveSettings(fastify.db, settings, request.body.menu)

      // a new window or zone moves the next window start
      if (
        request.body.settings.shopOpeningHours !== undefined ||
        timeZone !== undefined
      ) {
        await fastify.shopReopener.rearm()
      }

      // not awaited, as clearing the token starts a poll of every server
      if (sentToken !== undefined && sentToken !== storedToken) {
        fastify.downloadAgent.clear()
        fastify.gameServerPoll.agentTokenChanged().catch((error: unknown) => {
          fastify.log.error({ err: error }, 'Polling the game servers failed')
        })
      }
    },
  )
}

export default routes
