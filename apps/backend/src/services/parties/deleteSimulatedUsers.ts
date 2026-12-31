import { eq } from 'drizzle-orm'
import usersTable from '../../db/schema/users'
import type { Transaction } from './wipeParty'

// Removes the fake users of the party simulation and resolves with their count. A plain delete is safe after the wipe:
// the party tables that refer to a user are empty, and what remains (cards, push subscriptions, reminders, seats,
// ETI links) cascades with the user, while the audit log, orders and balance transactions keep their rows with the user
// set to null.
const deleteSimulatedUsers = async (tx: Transaction): Promise<number> => {
  const [result] = await tx
    .delete(usersTable)
    .where(eq(usersTable.isSimulated, true))
    .execute()
  return result.affectedRows
}

export default deleteSimulatedUsers
