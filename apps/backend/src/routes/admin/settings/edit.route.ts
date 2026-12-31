import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  editSettingsBodySchema,
  editSettingsPayloadSchema,
} from '@repo/shared/src/api/admin/settings/editSettings.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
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

      // the schema coerced the interval to a number, the table stores every value as text
      const settings = Object.fromEntries(
        Object.entries(request.body.settings).map(([name, value]) => [
          name,
          String(value),
        ]),
      )
      await saveSettings(fastify.db, settings, request.body.menu)
    },
  )
}

export default routes
