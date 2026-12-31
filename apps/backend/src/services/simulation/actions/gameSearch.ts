import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'
import type { ListGameSearchPayloadSchema } from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'
import type { GameSearchGamesPayloadSchema } from '@repo/shared/src/api/gaming/gameSearch/gameSearchGames.schema'
import { pick, presentAttendees, randomInt, read, send } from './helpers'
import type { SimUser } from '../simulatedUsers'
import type { ActionContext, ActionResult, SimulationAction } from './types'

const BASE_URL = '/api/gaming/game-search'

const NOTES = [
  '',
  'Casual round, everyone welcome',
  'Need one more for a full team',
  'Voice chat at my seat',
  'Quick match before dinner',
]

const create = async (
  context: ActionContext,
  actor: SimUser,
): Promise<ActionResult> => {
  const games = await read(context, actor, `${BASE_URL}/games`)
  if ('result' in games) {
    return games.result
  }
  const game = pick(context.random, games.data as GameSearchGamesPayloadSchema)
  if (!game) {
    return 'skipped'
  }
  return await send(context, actor, {
    method: 'POST',
    url: BASE_URL,
    body: {
      gameName: game.name,
      note: pick(context.random, NOTES) ?? '',
      maxPlayers: randomInt(context.random, 2, 6),
    },
  })
}

// One attendee looks for people to play with: they post a search, join or leave one, or start and end their own
const gameSearch: SimulationAction = {
  name: 'gameSearch',
  weight: 3,
  async run(context) {
    const actor = pick(context.random, await presentAttendees(context))
    if (!actor) {
      return 'skipped'
    }
    const list = await read(context, actor, BASE_URL)
    if ('result' in list) {
      return list.result
    }

    const searches = list.data as ListGameSearchPayloadSchema
    const own = searches.find((search) => search.creatorUserId === actor.id)
    const isPlayer = (search: ListGameSearchPayloadSchema[number]) =>
      search.players.some((player) => player.id === actor.id)
    // Each move is only built here and sent once it was picked, so one call sends one request
    const moves: (() => Promise<ActionResult>)[] = []

    if (own) {
      const next =
        own.status === GameSearchStatus.OPEN && own.players.length > 1
          ? GameSearchStatus.RUNNING
          : GameSearchStatus.DONE
      moves.push(() =>
        send(context, actor, {
          method: 'PUT',
          url: `${BASE_URL}/${String(own.id)}/status`,
          body: { status: next },
        }),
      )
    } else {
      moves.push(() => create(context, actor))
    }

    const joinable = searches.filter(
      (search) =>
        search.status === GameSearchStatus.OPEN &&
        search.players.length < search.maxPlayers &&
        !isPlayer(search),
    )
    const joined = pick(context.random, joinable)
    if (joined) {
      // joining is what a search is for, so it comes up more often than the other moves
      const join = () =>
        send(context, actor, {
          method: 'PUT',
          url: `${BASE_URL}/${String(joined.id)}/players/me`,
        })
      moves.push(join, join)
    }

    const leavable = searches.filter(
      (search) => search.creatorUserId !== actor.id && isPlayer(search),
    )
    const left = pick(context.random, leavable)
    if (left) {
      moves.push(() =>
        send(context, actor, {
          method: 'DELETE',
          url: `${BASE_URL}/${String(left.id)}/players/me`,
        }),
      )
    }

    const move = pick(context.random, moves)
    return await (move ? move() : 'skipped')
  },
}

export default gameSearch
