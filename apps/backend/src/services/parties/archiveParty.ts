import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { ArchivePartyBody } from '@repo/shared/src/api/admin/parties/archiveParty.schema'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import PartiesRepository from '../../db/repository/Parties'
import SettingsRepository from '../../db/repository/Settings'
import buildRecap from './buildRecap'
import wipeParty from './wipeParty'
import PartyArchiveError from './PartyArchiveError'

// The settings hold a day as yyyy-MM-dd; the archive stores it as midnight UTC, so the day reads the same everywhere
const toDay = (value: string | null): Date => {
  const day = new Date(`${value}T00:00:00.000Z`)
  return Number.isNaN(day.getTime()) ? new Date() : day
}

// Stores the recap of the running party, empties its tables and sets up the next one, all in one transaction: a
// failure anywhere leaves the party as it was. Resolves with the id of the stored party
const archiveParty = async (
  db: MySql2Database,
  next: ArchivePartyBody,
): Promise<number> =>
  await db.transaction(
    async (tx) => {
      const settings = new SettingsRepository(tx)
      const parties = new PartiesRepository(tx)

      // Two archives sent at once both find no recent row while the table is empty, and read committed takes no gap
      // locks; the name setting is always there, so its lock makes the second wait and then see the first one's row
      await settings.lock('name')
      if (await parties.lockArchivedWithinAMinute()) {
        throw new PartyArchiveError(ErrorCodes.partyJustArchived)
      }

      const recap = await buildRecap(tx)
      const { balance, revenue } = recap.money
      const hasOpenMoney =
        balance.outstanding !== 0 ||
        revenue.some((method) => method.unpaidTotal !== 0)
      if (hasOpenMoney && !next.acceptOpenMoney) {
        throw new PartyArchiveError(ErrorCodes.partyOpenMoney)
      }

      const id = await parties.insert({
        name: (await settings.findValue('name')) ?? '',
        start: toDay(await settings.findValue('lanPartyStart')),
        end: toDay(await settings.findValue('lanPartyEnd')),
        recap,
      })
      await wipeParty(tx)

      await settings.update('name', next.name)
      await settings.update('lanPartyStart', next.start)
      await settings.update('lanPartyEnd', next.end)
      return id
    },
    { isolationLevel: 'read committed' },
  )

export default archiveParty
