import type { PartyRecap } from '@repo/shared/src/api/general/parties/partyRecap.schema'

// Drops the clicks unless the user may see them; the response schema would let them through, since they are optional
const withoutSponsorClicks = (
  recap: PartyRecap,
  showClicks: boolean,
): PartyRecap => {
  if (showClicks) {
    return recap
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { sponsorClicks, ...rest } = recap
  return rest
}

export default withoutSponsorClicks
