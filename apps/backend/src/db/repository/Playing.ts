import type { MySql2Database } from 'drizzle-orm/mysql2'
import playingTable, {
  PlayingTable,
  PlayingTableNew,
} from '@repo/shared/src/db/schema/independent/playing'

class PlayingRepository {
  constructor(private db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<PlayingTable[]> {
    const result = await this.db.select().from(playingTable).execute()
    return result
  }

  async add(data: PlayingTableNew) {
    const result = await this.db
      .insert(playingTable)
      .values(data)
      .$returningId()
    return {
      ...result[0],
      ...data,
    }
  }
}

export default PlayingRepository
