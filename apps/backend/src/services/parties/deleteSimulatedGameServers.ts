import { eq } from 'drizzle-orm'
import gameServersTable from '../../db/schema/gameServers'
import type { Transaction } from './wipeParty'

// Removes the simulated game servers of the party simulation and resolves with their count. Their info and status
// events cascade with them.
const deleteSimulatedGameServers = async (tx: Transaction): Promise<number> => {
  const [result] = await tx
    .delete(gameServersTable)
    .where(eq(gameServersTable.isSimulated, true))
    .execute()
  return result.affectedRows
}

export default deleteSimulatedGameServers
