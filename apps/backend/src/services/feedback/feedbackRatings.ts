import type { CreateFeedbackPayloadSchema } from '@repo/shared/src/api/admin/feedback/createFeedback.schema'
import type { ListFeedbackPayloadSchema } from '@repo/shared/src/api/admin/feedback/listFeedback.schema'
import type { FeedbackTable } from '../../db/schema/independent/feedback'

type RatingColumns = Pick<
  FeedbackTable,
  'ratingFood' | 'ratingNetwork' | 'ratingOrganisation' | 'ratingOverall'
>

export const toRatings = (
  row: RatingColumns,
): CreateFeedbackPayloadSchema['ratings'] => ({
  food: row.ratingFood,
  network: row.ratingNetwork,
  organisation: row.ratingOrganisation,
  overall: row.ratingOverall,
})

// The payload shape of a stored feedback: the ratings of the four columns grouped, the dates as strings
export const toFeedbackEntry = (
  row: FeedbackTable,
): ListFeedbackPayloadSchema['entries'][number] => ({
  id: row.id,
  ip: row.ip,
  username: row.username,
  feedback: row.feedback,
  ratings: toRatings(row),
  createdAt: row.createdAt.toISOString(),
  handledAt: row.handledAt?.toISOString() ?? null,
})
