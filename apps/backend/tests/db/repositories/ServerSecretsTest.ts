import ServerSecretsRepository from '../../../src/db/repository/ServerSecrets'
import serverSecretsTable from '../../../src/db/schema/independent/serverSecrets'

class ServerSecretsTestRepository extends ServerSecretsRepository {
  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(serverSecretsTable).execute()
  }
}

export default ServerSecretsTestRepository
