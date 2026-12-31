import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import type {
  BoardPostEntry,
  ListBoardPayloadSchema,
} from '@repo/shared/src/api/general/board/listBoard.schema'
import { liveUsers, pick, presentAttendees, read, send } from './helpers'
import type { SimulationAction } from './types'

const BASE_URL = '/api/general/board'

// Above this many open posts of the simulation nobody posts a new one, so the board stays readable
const MAX_OPEN_POSTS = 8

const POSTS: { kind: BoardPostKind; title: string; body: string }[] = [
  { kind: BoardPostKind.LEND, title: 'Spare network cable, 5 m', body: '' },
  {
    kind: BoardPostKind.LEND,
    title: 'USB headset to borrow',
    body: 'Ask at my seat',
  },
  { kind: BoardPostKind.LEND, title: 'Phone charger (USB-C)', body: '' },
  {
    kind: BoardPostKind.LOST,
    title: 'Lost my black hoodie',
    body: 'Last seen near the entrance',
  },
  {
    kind: BoardPostKind.FOUND,
    title: 'Found a key ring',
    body: 'It is at the help desk',
  },
  {
    kind: BoardPostKind.OFFER,
    title: 'Leftover pizza, free to take',
    body: '',
  },
  {
    kind: BoardPostKind.WANTED,
    title: 'Looking for a spare keyboard',
    body: '',
  },
]

// Nothing stores that a lend post was given back, so the action remembers the ones it returned, like createdIds in
// poll.ts. A returned lend post is done and a later tick resolves it, which keeps lend posts from cycling forever.
const returnedIds = new Set<number>()

export type BoardMove = 'post' | 'borrow' | 'return' | 'resolve'

// The fuller the board, the likelier a post is dealt with instead of a new one opened, so the open posts settle around
// half the cap. At the cap the chance reaches 1 and nobody posts.
export const boardMove = (
  openCount: number,
  roll: number,
  post:
    { kind: BoardPostKind; borrower: unknown; returned: boolean } | undefined,
): BoardMove => {
  if (openCount === 0 || post === undefined) {
    return 'post'
  }
  if (roll >= openCount / MAX_OPEN_POSTS) {
    return 'post'
  }
  if (post.kind === BoardPostKind.LEND) {
    if (post.borrower) {
      return 'return'
    }
    return post.returned ? 'resolve' : 'borrow'
  }
  return 'resolve'
}

// One move on the board: a post goes up, a lend post is borrowed and lent or taken back, or the owner marks a post as
// done. The borrow is the one move with two requests, since the borrow request is only a notification and nothing
// stores it, so the owner has to lend in a second request.
const board: SimulationAction = {
  name: 'board',
  weight: 2,
  async run(context) {
    const present = await presentAttendees(context)
    const reader = pick(context.random, present)
    if (!reader) {
      return 'skipped'
    }
    const list = await read(context, reader, `${BASE_URL}/`)
    if ('result' in list) {
      return list.result
    }

    // the owner acts in person, so a post whose owner was deleted or blocked stays as it is
    const users = await liveUsers(context, 'attendee')
    const ownerOf = (post: BoardPostEntry) =>
      users.find((user) => user.id === post.author.id)
    const open = (list.data as ListBoardPayloadSchema).posts.filter(
      (post) => post.resolvedAt === null && ownerOf(post) !== undefined,
    )

    const post = pick(context.random, open)
    const move = boardMove(
      open.length,
      context.random(),
      post && { ...post, returned: returnedIds.has(post.id) },
    )

    if (move === 'post') {
      const template = pick(context.random, POSTS)
      if (!template) {
        return 'skipped'
      }
      return await send(context, reader, {
        method: 'POST',
        url: `${BASE_URL}/`,
        body: template,
      })
    }

    const owner = post && ownerOf(post)
    if (!post || !owner) {
      return 'skipped'
    }
    const postUrl = `${BASE_URL}/${String(post.id)}`

    if (move === 'borrow') {
      const borrower = pick(
        context.random,
        present.filter((user) => user.id !== owner.id),
      )
      if (!borrower) {
        return 'skipped'
      }
      const requested = await send(context, borrower, {
        method: 'POST',
        url: `${postUrl}/borrow-request`,
      })
      if (requested !== 'done') {
        return requested
      }
      return await send(context, owner, {
        method: 'PUT',
        url: `${postUrl}/lend`,
        body: { borrowerUserId: borrower.id },
      })
    }

    if (move === 'return') {
      const returned = await send(context, owner, {
        method: 'PUT',
        url: `${postUrl}/lend`,
        body: { borrowerUserId: null },
      })
      if (returned === 'done') {
        returnedIds.add(post.id)
      }
      return returned
    }

    const resolved = await send(context, owner, {
      method: 'PUT',
      url: postUrl,
      body: {
        kind: post.kind,
        title: post.title,
        body: post.body ?? '',
        resolved: true,
      },
    })
    if (resolved === 'done') {
      returnedIds.delete(post.id)
    }
    return resolved
  },
}

export default board
