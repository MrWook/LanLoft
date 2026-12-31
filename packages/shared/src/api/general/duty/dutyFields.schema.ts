import { Type } from '@fastify/type-provider-typebox'
import { nullableIntegerTypebox } from '../../gaming/tournaments/tournamentFields.schema'

// The lengths of the varchar columns dutyShifts.title and dutyShifts.note
export const DUTY_TITLE_MAX_LENGTH = 64
export const DUTY_NOTE_MAX_LENGTH = 255

// At least one character that is not whitespace
export const dutyTitleTypebox = Type.String({
  minLength: 1,
  maxLength: DUTY_TITLE_MAX_LENGTH,
  pattern: '\\S',
})

// An empty text means a shift without a note, so the note needs no null in the request
export const dutyNoteTypebox = Type.String({
  maxLength: DUTY_NOTE_MAX_LENGTH,
})

export const dutyDateTypebox = Type.String({ format: 'date-time' })

export const dutyShiftParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
})

// The fields an admin sends to plan a shift, the user is null while nobody is assigned
export const dutyShiftBodyFields = {
  title: dutyTitleTypebox,
  userId: nullableIntegerTypebox,
  start: dutyDateTypebox,
  end: dutyDateTypebox,
  note: dutyNoteTypebox,
}
