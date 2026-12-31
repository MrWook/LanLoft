import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  dutyDateTypebox,
  dutyNoteTypebox,
  dutyTitleTypebox,
} from './dutyFields.schema'

export const createDutySeriesBodySchema = Type.Object(
  {
    title: dutyTitleTypebox,
    note: dutyNoteTypebox,
    firstStart: dutyDateTypebox,
    lastStart: dutyDateTypebox,
    durationMinutes: Type.Integer({ minimum: 15, maximum: 1440 }),
    intervalMinutes: Type.Integer({ minimum: 15, maximum: 10080 }),
  },
  { additionalProperties: false },
)

export const createDutySeriesPayloadSchema = Type.Object({
  seriesId: Type.Number(),
  count: Type.Number(),
})

// Errors carry no data, so a delete that needs a confirmation answers with the held shifts
export const deleteDutySeriesPayloadSchema = Type.Union([
  Type.Object({
    status: Type.Literal('confirmNeeded'),
    held: Type.Array(
      Type.Object({
        id: Type.Number(),
        title: Type.String(),
        start: dutyDateTypebox,
        holderName: Type.String(),
      }),
    ),
  }),
  Type.Object({
    status: Type.Literal('deleted'),
    deleted: Type.Number(),
    kept: Type.Number(),
  }),
])

export type CreateDutySeriesBodySchema = Static<
  typeof createDutySeriesBodySchema
>
export type CreateDutySeriesPayloadSchema = Static<
  typeof createDutySeriesPayloadSchema
>
export type DeleteDutySeriesPayloadSchema = Static<
  typeof deleteDutySeriesPayloadSchema
>
