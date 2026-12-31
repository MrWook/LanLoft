import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { listAttendancePayloadSchema } from '@repo/shared/src/api/admin/attendance/listAttendance.schema'
import UsersRepository from '../../../db/repository/Users'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the attendees with their payment and check-in',
    tags: ['Attendance'],
    response: {
      200: listAttendancePayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'attendanceList' } },
    async () => {
      const usersRepository = new UsersRepository(fastify.db)

      // Blocked and deleted users are no attendees, so they are neither listed nor counted.
      const users = await usersRepository.findByStatus(UserStatus.ACTIVE)

      return {
        users: users.map(({ id, username, status, paidAt, checkedInAt }) => ({
          id,
          username,
          status,
          paidAt,
          checkedInAt,
        })),
        counts: {
          active: users.length,
          paid: users.filter((user) => user.paidAt !== null).length,
          checkedIn: users.filter((user) => user.checkedInAt !== null).length,
        },
      }
    },
  )
}

export default routes
