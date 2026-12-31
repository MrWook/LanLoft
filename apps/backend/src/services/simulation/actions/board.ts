import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import type {
  BoardPostEntry,
  ListBoardPayloadSchema,
} from '@repo/shared/src/api/general/board/listBoard.schema'
import { liveUsers, pick, presentAttendees, read, send } from './helpers'
import type { ActionResult, SimulationAction } from './types'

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

// One move on the board: a post goes up, a borrower asks for a lend post, its owner lends or takes it back, or the
// owner marks a post as done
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
    // Each move is only built here and sent once it was picked, so one call sends one request
    const moves: (() => Promise<ActionResult>)[] = []

    const post = pick(context.random, open)
    const owner = post && ownerOf(post)
    if (post && owner) {
      const postUrl = `${BASE_URL}/${String(post.id)}`
      const others = present.filter((user) => user.id !== owner.id)
      const borrower = pick(context.random, others)
      if (post.kind === BoardPostKind.LEND && post.borrower) {
        moves.push(() =>
          send(context, owner, {
            method: 'PUT',
            url: `${postUrl}/lend`,
            body: { borrowerUserId: null },
          }),
        )
      } else if (post.kind === BoardPostKind.LEND && borrower) {
        moves.push(
          () =>
            send(context, borrower, {
              method: 'POST',
              url: `${postUrl}/borrow-request`,
            }),
          () =>
            send(context, owner, {
              method: 'PUT',
              url: `${postUrl}/lend`,
              body: { borrowerUserId: borrower.id },
            }),
        )
      }
      if (!post.borrower) {
        moves.push(() =>
          send(context, owner, {
            method: 'PUT',
            url: postUrl,
            body: {
              kind: post.kind,
              title: post.title,
              body: post.body ?? '',
              resolved: true,
            },
          }),
        )
      }
    }

    const template = pick(context.random, POSTS)
    if (open.length < MAX_OPEN_POSTS && template) {
      moves.push(() =>
        send(context, reader, {
          method: 'POST',
          url: `${BASE_URL}/`,
          body: template,
        }),
      )
    }

    const move = pick(context.random, moves)
    return move ? await move() : 'skipped'
  },
}

export default board
