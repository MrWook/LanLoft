import type SettingsRepository from '../../db/repository/Settings'
import checkRepeat from './checkRepeat'
import { findPartySchedule } from './nextScheduledSend'

// The repeat a route stores for a scheduled announcement, null for one that is sent once. The party's end is only
// read when the repeat has no end of its own. A refused repeat throws the error the route gives, so that the create
// and the edit answer alike.
export default async function readRepeat(
  settings: Pick<SettingsRepository, 'findAll'>,
  input: {
    readonly sendAt: Date
    readonly repeatEveryHours?: number
    readonly repeatUntil?: string
  },
  errors: { readonly invalid: () => Error; readonly noEnd: () => Error },
): Promise<{ repeatEveryHours: number; repeatUntil: Date | null } | null> {
  const needsPartyEnd =
    input.repeatEveryHours !== undefined && input.repeatUntil === undefined
  let partyEnd: Date | null = null
  if (needsPartyEnd) {
    const { partyEnd: end } = await findPartySchedule(settings)
    partyEnd = end
  }
  const repeat = checkRepeat(input, partyEnd)
  switch (repeat.status) {
    case 'none':
      return null
    case 'ok':
      return {
        repeatEveryHours: repeat.repeatEveryHours,
        repeatUntil: repeat.repeatUntil,
      }
    case 'invalid':
      throw errors.invalid()
    case 'noEnd':
      throw errors.noEnd()
    default: {
      const unreachable: never = repeat
      throw new Error(`Unhandled repeat ${JSON.stringify(unreachable)}`)
    }
  }
}
