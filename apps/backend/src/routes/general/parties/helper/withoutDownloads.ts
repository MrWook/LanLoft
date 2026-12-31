import type { PartyRecap } from '@repo/shared/src/api/general/parties/partyRecap.schema'

// Drops the top downloads unless the user may see them; the response schema would let them through, since they are optional
const withoutDownloads = (
  recap: PartyRecap,
  showDownloads: boolean,
): PartyRecap => {
  if (showDownloads) {
    return recap
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { downloads, ...rest } = recap
  return rest
}

export default withoutDownloads
