import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import bcrypt from 'bcrypt'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import {
  registerBodySchema,
  registerPayloadSchema,
  SELF_REGISTRATION_APPROVAL_SETTING,
  SELF_REGISTRATION_SETTING,
} from '@repo/shared/src/api/authenticate/register.schema'
import { ATTENDEE_PERMISSION_GROUP_NAME } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import UsersRepository from '../../db/repository/Users'
import SettingsRepository from '../../db/repository/Settings'
import PermissionGroupsRepository from '../../db/repository/PermissionGroups'
import isDuplicateEntry from '../../db/isDuplicateEntry'
import startSession from './helper/startSession'

const USERNAME_INDEX = 'username'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Sign up as an attendee, while the settings allow it',
    tags: ['authenticate'],
    body: registerBodySchema,
    response: {
      200: registerPayloadSchema,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      429: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/register',
    {
      schema,
      config: {
        isPermissionNeeded: false,
        name: 'register',
        // Every sign-up hashes a password and adds an account, so the limit caps that load. It counts per IP, and at the
        // party every attendee comes from the venue's address, so it is set for everyone signing up at the start at once.
        // Junk accounts are kept out by the approval setting, not by the limit
        rateLimit: { max: 60, timeWindow: '15 minutes' },
        // an active attendee shows up in the attendee list
        liveUpdateTopics: [LiveUpdateTopic.ATTENDEES, LiveUpdateTopic.USERS],
      },
    },
    async (request, reply) => {
      const settingsRepository = new SettingsRepository(fastify.db)
      const [isOpen, needsApproval] = await Promise.all([
        settingsRepository.findValue(SELF_REGISTRATION_SETTING),
        settingsRepository.findValue(SELF_REGISTRATION_APPROVAL_SETTING),
      ])
      if (isOpen !== 'true') {
        throw fastify.customErrors.registrationClosed({ origin: 'register' })
      }

      // the group is found by its name, as it can't be renamed or removed, unlike its id that a fresh seed decides
      const group = await new PermissionGroupsRepository(fastify.db).findByName(
        ATTENDEE_PERMISSION_GROUP_NAME,
      )
      if (!group) {
        throw fastify.customErrors.notFound({ origin: 'register: group' })
      }

      const passwordHashed = await bcrypt.hash(
        request.body.password,
        fastify.config.APP_STATIC.password.bcryptCost,
      )
      // anything but an explicit 'false' asks for the approval, the safer of the two
      const status =
        needsApproval === 'false' ? UserStatus.ACTIVE : UserStatus.REGISTERED
      const usersRepository = new UsersRepository(fastify.db)
      // The collation ignores trailing spaces only, so a leading one would let a name pass the check next to the same
      // name without it
      const username = request.body.username.trim()
      // the username index doesn't know the nicknames, so the name is checked and taken under the name lock
      let user
      try {
        user = await usersRepository.withNameLock(async (users) => {
          const isTaken = await users.isNameTaken(username)
          if (isTaken) {
            throw fastify.customErrors.usernameTaken({ origin: 'register' })
          }
          return await users.create({
            username,
            password: passwordHashed,
            status,
            isSuper: false,
            mustChangePassword: false,
            permissionGroupId: group.id,
          })
        })
      } catch (error) {
        if (isDuplicateEntry(error, USERNAME_INDEX)) {
          throw fastify.customErrors.usernameTaken({ origin: 'register' })
        }
        throw error
      }

      if (status !== UserStatus.ACTIVE) {
        return { status }
      }
      return {
        status,
        session: await startSession(fastify, reply, {
          ...user,
          passwordChangedAt: null,
        }),
      }
    },
  )
}

export default routes
