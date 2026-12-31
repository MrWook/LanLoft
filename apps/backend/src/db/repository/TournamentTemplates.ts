import type { MySql2Database } from 'drizzle-orm/mysql2'
import { asc, eq } from 'drizzle-orm'
import type { TournamentTemplate } from '@repo/shared/src/api/gaming/tournaments/templates.schema'
import tournamentTemplatesTable, {
  type TournamentTemplatesTableNew,
} from '../schema/tournament/tournamentTemplates'
import isDuplicateEntry from '../isDuplicateEntry'
import isMissingReference from '../isMissingReference'

const NAME_INDEX = 'tournamentTemplates_name_unique'
const GAME_FOREIGN_KEY = 'tournamentTemplates_gameName_games_name_fkey'

// What a template holds besides the id and the time it was saved
export type TournamentTemplateFields = Omit<
  TournamentTemplatesTableNew,
  'id' | 'createdAt'
>

// gameMissing: the route checks the game unlocked, so a merge can delete it before the write
export type TournamentTemplateCreateResult =
  | { status: 'created'; id: number }
  | { status: 'nameTaken' }
  | { status: 'gameMissing' }

export type TournamentTemplateUpdateResult =
  'updated' | 'nameTaken' | 'notFound' | 'gameMissing'

class TournamentTemplatesRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // By name, as the dialog lists them
  async findAll(): Promise<TournamentTemplate[]> {
    return await this.db
      .select({
        id: tournamentTemplatesTable.id,
        name: tournamentTemplatesTable.name,
        gameName: tournamentTemplatesTable.gameName,
        mode: tournamentTemplatesTable.mode,
        teamSize: tournamentTemplatesTable.teamSize,
        minTeamSize: tournamentTemplatesTable.minTeamSize,
        maxTeams: tournamentTemplatesTable.maxTeams,
        description: tournamentTemplatesTable.description,
        rules: tournamentTemplatesTable.rules,
        settings: tournamentTemplatesTable.settings,
        startOffsetMinutes: tournamentTemplatesTable.startOffsetMinutes,
      })
      .from(tournamentTemplatesTable)
      .orderBy(
        asc(tournamentTemplatesTable.name),
        asc(tournamentTemplatesTable.id),
      )
      .execute()
  }

  // A taken name is caught by its unique index, so two saves at the same moment can't both pass
  async create(
    fields: TournamentTemplateFields,
    now: Date,
  ): Promise<TournamentTemplateCreateResult> {
    try {
      const [{ id }] = await this.db
        .insert(tournamentTemplatesTable)
        .values({ ...fields, createdAt: now })
        .$returningId()
      return { status: 'created', id }
    } catch (error) {
      if (isDuplicateEntry(error, NAME_INDEX)) {
        return { status: 'nameTaken' }
      }
      if (isMissingReference(error, GAME_FOREIGN_KEY)) {
        return { status: 'gameMissing' }
      }
      throw error
    }
  }

  async update(
    id: number,
    fields: TournamentTemplateFields,
  ): Promise<TournamentTemplateUpdateResult> {
    try {
      // affectedRows counts the rows that matched, so a save that changes nothing is no "not found"
      const result = await this.db
        .update(tournamentTemplatesTable)
        .set(fields)
        .where(eq(tournamentTemplatesTable.id, id))
        .execute()
      return result[0].affectedRows > 0 ? 'updated' : 'notFound'
    } catch (error) {
      if (isDuplicateEntry(error, NAME_INDEX)) {
        return 'nameTaken'
      }
      if (isMissingReference(error, GAME_FOREIGN_KEY)) {
        return 'gameMissing'
      }
      throw error
    }
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(tournamentTemplatesTable)
      .where(eq(tournamentTemplatesTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default TournamentTemplatesRepository
