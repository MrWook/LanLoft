import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  and,
  asc,
  count,
  countDistinct,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  sql,
  type SQL,
} from 'drizzle-orm'
import {
  PARTY_RECAP_VERSION,
  type PartyRecap,
} from '@repo/shared/src/api/general/parties/partyRecap.schema'
import {
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { resolveTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import { OrderStatus } from '@repo/shared/src/api/general/orders/orderTypes'
import type { OrderReportPayload } from '@repo/shared/src/api/admin/orders/orderReport.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import etiGameSessionsTable from '../../db/schema/independent/etiGameSessions'
import gamesTable from '../../db/schema/independent/games'
import tournamentsTable from '../../db/schema/tournament/tournaments'
import tournamentTeamsTable from '../../db/schema/tournament/tournamentTeams'
import tournamentMatchesTable from '../../db/schema/tournament/tournamentMatches'
import tournamentMatchTeamsTable from '../../db/schema/tournament/tournamentMatchTeams'
import pollTable from '../../db/schema/poll/poll'
import pollItemsTable from '../../db/schema/poll/pollItems'
import pollVotesTable from '../../db/schema/poll/pollVotes'
import ordersTable from '../../db/schema/orders/orders'
import sponsorsTable from '../../db/schema/independent/sponsors'
import downloadsTable from '../../db/schema/independent/downloads'
import sponsorClicksTable from '../../db/schema/sponsorClicks'
import usersTable from '../../db/schema/users'
import OrdersRepository from '../../db/repository/Orders'
import BalanceRepository from '../../db/repository/Balance'
import FeedbackRepository from '../../db/repository/Feedback'
import { computeStandings } from '../tournament/standings'
import type {
  EngineMatch,
  EngineMatchTeam,
  EngineTournament,
} from '../tournament/types'
import type { Transaction } from './wipeParty'

const TOP_GAMES = 10
const TOP_ITEMS = 5
const TOP_DOWNLOADS = 10
const PODIUM_PLACES = 3

// A player counts once per game, however many sessions they had in it, ended or open.
const readTopGames = async (db: MySql2Database | Transaction) =>
  await db
    .select({
      name: gamesTable.name,
      players: countDistinct(etiGameSessionsTable.playerId),
    })
    .from(etiGameSessionsTable)
    .innerJoin(gamesTable, eq(gamesTable.etiId, etiGameSessionsTable.etiGameId))
    .groupBy(gamesTable.name)
    .orderBy(
      desc(countDistinct(etiGameSessionsTable.playerId)),
      asc(gamesTable.name),
    )
    .limit(TOP_GAMES)
    .execute()

// The standings of the engine give every mode its places, and a tie (the two losers of the semi finals, a draw in a
// round robin) shares one, so a podium can hold more than three names and each keeps its place. Names come from the
// teams, so guests and deleted users still read correctly.
const readTournaments = async (
  db: MySql2Database | Transaction,
): Promise<PartyRecap['tournaments']> => {
  const finished = await db
    .select()
    .from(tournamentsTable)
    .where(eq(tournamentsTable.status, TournamentStatus.DONE))
    .orderBy(asc(tournamentsTable.startsAt), asc(tournamentsTable.id))
    .execute()
  if (!finished.length) {
    return []
  }
  const ids = finished.map((tournament) => tournament.id)

  const teams = await db
    .select()
    .from(tournamentTeamsTable)
    .where(
      and(
        inArray(tournamentTeamsTable.tournamentId, ids),
        // A team that dropped out of a Swiss tournament stays in its standings
        inArray(tournamentTeamsTable.status, [
          TournamentTeamStatus.PLAYING,
          TournamentTeamStatus.WITHDRAWN,
        ]),
      ),
    )
    .orderBy(asc(tournamentTeamsTable.seed), asc(tournamentTeamsTable.id))
    .execute()
  const matches = await db
    .select()
    .from(tournamentMatchesTable)
    .where(inArray(tournamentMatchesTable.tournamentId, ids))
    .execute()
  const matchTeams = await db
    .select({
      matchId: tournamentMatchTeamsTable.matchId,
      teamId: tournamentMatchTeamsTable.teamId,
      slot: tournamentMatchTeamsTable.slot,
      score: tournamentMatchTeamsTable.score,
      rank: tournamentMatchTeamsTable.rank,
    })
    .from(tournamentMatchTeamsTable)
    .innerJoin(
      tournamentMatchesTable,
      eq(tournamentMatchesTable.id, tournamentMatchTeamsTable.matchId),
    )
    .where(inArray(tournamentMatchesTable.tournamentId, ids))
    .orderBy(
      asc(tournamentMatchTeamsTable.slot),
      asc(tournamentMatchTeamsTable.teamId),
    )
    .execute()

  const teamsOfMatch = new Map<number, EngineMatchTeam[]>()
  for (const { matchId, ...team } of matchTeams) {
    teamsOfMatch.set(matchId, [...(teamsOfMatch.get(matchId) ?? []), team])
  }
  const keyOf = (id: number | null) => (id === null ? null : String(id))

  return finished.map((tournament) => {
    const ownTeams = teams.filter((team) => team.tournamentId === tournament.id)
    const engine: EngineTournament = {
      mode: tournament.mode,
      settings: resolveTournamentSettings(tournament.mode, tournament.settings),
      // A playing team always has a seed, as the start draws one for every team; a missing one sorts after the
      // others.
      teams: ownTeams.map((team) => ({
        id: team.id,
        seed: team.seed ?? Number.MAX_SAFE_INTEGER,
        isWithdrawn: team.status === TournamentTeamStatus.WITHDRAWN,
      })),
      matches: matches
        .filter((match) => match.tournamentId === tournament.id)
        .map((match): EngineMatch => ({
          key: String(match.id),
          stage: match.stage,
          group: match.group,
          round: match.round,
          position: match.position,
          status: match.status,
          isBye: match.isBye,
          nextKey: keyOf(match.nextMatchId),
          nextSlot: match.nextSlot,
          loserNextKey: keyOf(match.loserNextMatchId),
          loserNextSlot: match.loserNextSlot,
          placeFrom: match.placeFrom,
          reportedByTeamId: match.reportedByTeamId,
          teams: teamsOfMatch.get(match.id) ?? [],
        })),
    }
    const nameOf = new Map(ownTeams.map((team) => [team.id, team.name]))
    const podium = computeStandings(engine).flatMap((row) => {
      const name = nameOf.get(row.teamId)
      return row.place !== null &&
        row.place <= PODIUM_PLACES &&
        name !== undefined
        ? [{ place: row.place, name }]
        : []
    })

    return { name: tournament.name, game: tournament.gameName, podium }
  })
}

const readPolls = async (
  db: MySql2Database | Transaction,
): Promise<PartyRecap['polls']> => {
  const rows = await db
    .select({
      pollId: pollTable.id,
      question: pollTable.title,
      label: pollItemsTable.name,
      votes: count(pollVotesTable.id),
    })
    .from(pollTable)
    .innerJoin(pollItemsTable, eq(pollItemsTable.pollId, pollTable.id))
    .leftJoin(pollVotesTable, eq(pollVotesTable.itemId, pollItemsTable.id))
    .groupBy(
      pollTable.id,
      pollTable.title,
      pollItemsTable.id,
      pollItemsTable.name,
    )
    .orderBy(
      asc(pollTable.createdAt),
      asc(pollTable.id),
      asc(pollItemsTable.id),
    )
    .execute()

  const polls = new Map<number, PartyRecap['polls'][number]>()
  for (const { pollId, question, label, votes } of rows) {
    const poll = polls.get(pollId) ?? { question, options: [] }
    poll.options.push({ label, votes })
    polls.set(pollId, poll)
  }
  return [...polls.values()]
}

// Names and links only: the logo is a file, and the recap keeps no id of a file.
const readSponsors = async (
  db: MySql2Database | Transaction,
): Promise<NonNullable<PartyRecap['sponsors']>> =>
  await db
    .select({ name: sponsorsTable.name, link: sponsorsTable.link })
    .from(sponsorsTable)
    .orderBy(asc(sponsorsTable.position), asc(sponsorsTable.id))
    .execute()

// Every sponsor of the party with its clicks, 0 included, by name: a sponsor can be deleted after the party. A sponsor
// deleted before the archive took its row in the clicks table along.
const readSponsorClicks = async (
  db: MySql2Database | Transaction,
): Promise<NonNullable<PartyRecap['sponsorClicks']>> =>
  await db
    .select({
      name: sponsorsTable.name,
      clicks: sql<number>`COALESCE(${sponsorClicksTable.count}, 0)`.mapWith(
        Number,
      ),
    })
    .from(sponsorsTable)
    .leftJoin(
      sponsorClicksTable,
      eq(sponsorClicksTable.sponsorId, sponsorsTable.id),
    )
    .orderBy(asc(sponsorsTable.position), asc(sponsorsTable.id))
    .execute()

// A download nobody fetched is no top download, and a tie goes by name so the order is stable.
const readTopDownloads = async (
  db: MySql2Database | Transaction,
): Promise<NonNullable<PartyRecap['downloads']>> =>
  await db
    .select({
      name: downloadsTable.name,
      fetchCount: downloadsTable.fetchCount,
    })
    .from(downloadsTable)
    .where(gt(downloadsTable.fetchCount, 0))
    .orderBy(desc(downloadsTable.fetchCount), asc(downloadsTable.name))
    .limit(TOP_DOWNLOADS)
    .execute()

const countUsers = async (
  db: MySql2Database | Transaction,
  where: SQL | undefined,
) => {
  const [row] = await db
    .select({ total: count() })
    .from(usersTable)
    .where(where)
    .execute()
  return row.total
}

// It runs one query per section, so the builder is cheap enough for a live preview. It takes a transaction as well, so
// the archive builds the recap from exactly the data it then wipes. It always returns the money, the sponsor clicks and the ratings, and the public routes leave them out for whoever may not see the orders report, the sponsors admin list or the feedback list.
const buildRecap = async (
  db: MySql2Database | Transaction,
): Promise<PartyRecap & { money: OrderReportPayload }> => {
  const report = await new OrdersRepository(db).report()
  const balance = await new BalanceRepository(db).totals()
  const money = { ...report, balance }
  const [{ total: doneOrders }] = await db
    .select({ total: count() })
    .from(ordersTable)
    .where(eq(ordersTable.status, OrderStatus.DONE))
    .execute()
  // The report expands bundles into their items, so the top items are counted the same way as the item totals.
  const topItems = money.itemTotals
    .filter((item) => item.done > 0)
    .sort((a, b) => b.done - a.done || a.name.localeCompare(b.name))
    .slice(0, TOP_ITEMS)
    .map((item) => ({ name: item.name, amount: item.done }))

  // Registered means an active user, the ones the attendee list shows: a user with the status registered still waits for
  // the approval.
  const active = eq(usersTable.status, UserStatus.ACTIVE)

  const topGames = await readTopGames(db)
  const tournaments = await readTournaments(db)
  const polls = await readPolls(db)
  const sponsors = await readSponsors(db)
  const sponsorClicks = await readSponsorClicks(db)
  const downloads = await readTopDownloads(db)
  const ratings = await new FeedbackRepository(db).summary()
  const registered = await countUsers(db, active)
  const checkedIn = await countUsers(
    db,
    and(active, isNotNull(usersTable.checkedInAt)),
  )
  return {
    version: PARTY_RECAP_VERSION,
    topGames,
    tournaments,
    polls,
    sponsors,
    sponsorClicks,
    downloads,
    ratings,
    orders: { count: doneOrders, topItems },
    money,
    attendees: { registered, checkedIn },
  }
}

export default buildRecap
