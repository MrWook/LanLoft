import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  updateAttendanceBodySchema,
  updateAttendanceParamsSchema,
  updateAttendancePayloadSchema,
} from '@repo/shared/src/api/admin/attendance/updateAttendance.schema'
import UsersRepository from '../../../db/repository/Users'

const ROUTE_NAME = 'attendanceUpdate'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Mark an attendee as paid or checked in',
    tags: ['Attendance'],
    params: updateAttendanceParamsSchema,
    body: updateAttendanceBodySchema,
    response: {
      200: updateAttendancePayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: ROUTE_NAME,
        // The other desk phones show the change, and the recap counts who checked in.
        liveUpdateTopics: [LiveUpdateTopic.USERS, LiveUpdateTopic.ATTENDEES],
      },
    },
    async (request) => {
      const usersRepository = new UsersRepository(fastify.db)

      const user = await usersRepository.setAttendance(
        request.params.id,
        request.body,
        new Date(),
      )
      if (!user) {
        throw fastify.customErrors.userNotFound({ origin: ROUTE_NAME })
      }

      return {
        id: user.id,
        username: user.username,
        nickname: user.nickname,
        status: user.status,
        paidAt: user.paidAt,
        checkedInAt: user.checkedInAt,
      }
    },
  )
}

export default routes
