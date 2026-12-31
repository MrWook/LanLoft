import { type Static, Type } from '@fastify/type-provider-typebox'

const dutyUserEntry = Type.Object({
  id: Type.Number(),
  // the nickname, or the username without one
  displayName: Type.String(),
})
export type DutyUserEntry = Static<typeof dutyUserEntry>

export const dutyUsersPayloadSchema = Type.Object({
  users: Type.Array(dutyUserEntry),
})
export type DutyUsersPayloadSchema = Static<typeof dutyUsersPayloadSchema>
