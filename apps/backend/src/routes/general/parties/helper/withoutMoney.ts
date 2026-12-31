import type { PartyRecap } from '@repo/shared/src/api/general/parties/partyRecap.schema'

// Drops the money unless the user may see it; the response schema would let it through, since it is optional there
const withoutMoney = (recap: PartyRecap, showMoney: boolean): PartyRecap => {
  if (showMoney) {
    return recap
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { money, ...rest } = recap
  return rest
}

export default withoutMoney
