import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { ArchivePartyBody } from '@repo/shared/src/api/admin/parties/archiveParty.schema'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import PartiesRepository from '../../db/repository/Parties'
import OrdersRepository from '../../db/repository/Orders'
import SettingsRepository, {
  DEFAULT_TIME_ZONE,
} from '../../db/repository/Settings'
import buildRecap from './buildRecap'
import wipeParty, { WIPE_TRANSACTION_CONFIG } from './wipeParty'
import deleteSimulatedUsers from './deleteSimulatedUsers'
import deleteSimulatedGameServers from './deleteSimulatedGameServers'
import {
  readCarryOver,
  writeCarryOver,
  type CarryOverResult,
} from './carryOver'
import PartyArchiveError from './PartyArchiveError'

// The settings hold a day as yyyy-MM-dd, or as the ISO time of its midnight UTC once the settings page saved it, so the
// first ten characters are the day. The archive stores it as midnight UTC, so the day reads the same everywhere. A
// missing or broken day fails the archive instead of storing today, which would file the party under a wrong date.
const toDay = (name: string, value: string | null): Date => {
  const day = new Date(`${(value ?? '').slice(0, 10)}T00:00:00.000Z`)
  if (Number.isNaN(day.getTime())) {
    throw new Error(`The setting ${name} holds no day: ${value}`)
  }
  return day
}

// Stores the recap of the running party, empties its tables and sets up the next one, all in one transaction: a
// failure anywhere leaves the party as it was. It resolves with the id of the stored party and what the next party took
// over from the timetable and the duty rota. beforeWipe runs once every refusal has been checked, so a refused archive
// leaves what it would stop (the party simulation) running. onImagesWiped gets the stored paths of the help desk
// pictures, whose files the caller removes once the transaction committed.
const archiveParty = async (
  db: MySql2Database,
  next: ArchivePartyBody,
  beforeWipe: () => Promise<void> = () => Promise.resolve(),
  onImagesWiped: (paths: readonly string[]) => void = () => undefined,
): Promise<{ id: number } & CarryOverResult> =>
  await db.transaction(
    async (tx) => {
      const settings = new SettingsRepository(tx)
      const parties = new PartiesRepository(tx)

      // Two archives sent at once both find no recent row while the table is empty; the name setting is always
      // there, so its lock makes the second wait and then see the first one's row. The snapshot of the plain reads
      // below starts with the first of them (in buildRecap), so it is taken after this lock and sees the first
      // archive's commit.
      await settings.lock('name')
      const isJustArchived = await parties.lockArchivedWithinAMinute()
      if (isJustArchived) {
        throw new PartyArchiveError(ErrorCodes.partyJustArchived)
      }

      const recap = await buildRecap(tx)
      const { balance, revenue } = recap.money
      // A debt is open money as well: a host below 0 after a canceled food run owes what another attendee holds. So is
      // an order still ordered or ready: the revenue counts only the done ones, while an open one may be paid at the
      // counter or charged to a balance already, and the wipe would leave that money without an order.
      const openOrders = await new OrdersRepository(tx).countOpen()
      const hasOpenMoney =
        balance.outstanding !== 0 ||
        balance.debt !== 0 ||
        revenue.some((method) => method.unpaidTotal !== 0) ||
        openOrders > 0
      // The money is read without locking the order and balance tables, so an order or top-up committed between this
      // check and the wipe is deleted unannounced. That is accepted: the admin archives once at the end of the party,
      // when the counter is closed, and a lock on every money table would stall the whole app for a rare race.
      if (hasOpenMoney && !next.acceptOpenMoney) {
        throw new PartyArchiveError(ErrorCodes.partyOpenMoney)
      }

      const name = await settings.findValue('name')
      const start = await settings.findValue('lanPartyStart')
      const end = await settings.findValue('lanPartyEnd')
      const party = {
        name: name ?? '',
        start: toDay('lanPartyStart', start),
        end: toDay('lanPartyEnd', end),
        recap,
      }

      const timeZone =
        (await settings.findValue('timeZone')) ?? DEFAULT_TIME_ZONE
      // The next party takes the timetable, the single shifts and the series over, so they are read before the wipe empties them.
      const carryOverSource = await readCarryOver(tx)

      // The transaction holds only the name setting and the parties rows here, which the simulation never touches,
      // so waiting for its build or tick cannot deadlock.
      await beforeWipe()

      const id = await parties.insert(party)
      const imagePaths = await wipeParty(tx)
      onImagesWiped(imagePaths)
      await deleteSimulatedUsers(tx)
      await deleteSimulatedGameServers(tx)

      await settings.update('name', next.name)
      await settings.update('lanPartyStart', next.start)
      await settings.update('lanPartyEnd', next.end)
      const carryOver = await writeCarryOver(tx, carryOverSource, {
        old: {
          start: party.start.toISOString().slice(0, 10),
          end: party.end.toISOString().slice(0, 10),
        },
        next: { start: next.start, end: next.end },
        timeZone,
      })
      return { id, ...carryOver }
    },
    // See WIPE_TRANSACTION_CONFIG: repeatable read keeps the writes out of the wiped tables until the commit
    WIPE_TRANSACTION_CONFIG,
  )

export default archiveParty
