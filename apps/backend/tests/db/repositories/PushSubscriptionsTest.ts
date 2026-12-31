import PushSubscriptionsRepository from '../../../src/db/repository/PushSubscriptions'
import pushSubscriptionsTable from '../../../src/db/schema/pushSubscriptions'

class PushSubscriptionsTestRepository extends PushSubscriptionsRepository {
  async findAll() {
    return await this.db.select().from(pushSubscriptionsTable).execute()
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(pushSubscriptionsTable).execute()
  }
}

export default PushSubscriptionsTestRepository
