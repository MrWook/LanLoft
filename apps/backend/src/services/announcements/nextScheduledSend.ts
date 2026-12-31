import partyWindow from '../orders/partyWindow'
import nextRepeatAt from './nextRepeatAt'
import {
  DEFAULT_TIME_ZONE,
  type default as SettingsRepository,
} from '../../db/repository/Settings'

export interface PartySchedule {
  // the end of the last day of the party, null while the dates are missing or unreadable
  partyEnd: Date | null
  timeZone: string
}

export interface RepeatingEntry {
  sendAt: Date
  everyHours: number
  // null: the end of the party
  until: Date | null
}

export const findPartySchedule = async (
  settings: Pick<SettingsRepository, 'findAll'>,
): Promise<PartySchedule> => {
  const all = await settings.findAll()
  const valueOf = (name: string) =>
    all.find((setting) => setting.name === name)?.value
  const timeZone = valueOf('timeZone') ?? DEFAULT_TIME_ZONE
  const window = partyWindow(
    valueOf('lanPartyStart'),
    valueOf('lanPartyEnd'),
    timeZone,
  )
  return { partyEnd: window?.end ?? null, timeZone }
}

// The time a repeating entry moves to after a send at `now`, null when there is none left: the next repeat is past
// `repeatUntil` or, without one, not before the end of the party (which is exclusive), or neither end is known.
const nextScheduledSend = (
  entry: RepeatingEntry,
  schedule: PartySchedule,
  now: Date,
): Date | null => {
  const next = nextRepeatAt(
    {
      sendAt: entry.sendAt,
      repeatEveryHours: entry.everyHours,
      now,
    },
    schedule.timeZone,
  )
  if (entry.until !== null) {
    return next <= entry.until ? next : null
  }
  return schedule.partyEnd !== null && next < schedule.partyEnd ? next : null
}

export default nextScheduledSend
