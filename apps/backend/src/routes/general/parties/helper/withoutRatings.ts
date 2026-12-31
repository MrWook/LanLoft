import type { PartyRecap } from '@repo/shared/src/api/general/parties/partyRecap.schema'

// Drops the ratings unless the user may see them; the response schema would let them through, since they are optional
const withoutRatings = (
  recap: PartyRecap,
  showRatings: boolean,
): PartyRecap => {
  if (showRatings) {
    return recap
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { ratings, ...rest } = recap
  return rest
}

export default withoutRatings
