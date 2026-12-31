import { Type, type Static } from '@fastify/type-provider-typebox'

export const remindTimetableParamsSchema = Type.Object({
  id: Type.Number(),
})

export const remindTimetableBodySchema = Type.Object({
  remind: Type.Boolean(),
})

export type RemindTimetableParamsSchema = Static<
  typeof remindTimetableParamsSchema
>
export type RemindTimetableBodySchema = Static<typeof remindTimetableBodySchema>
