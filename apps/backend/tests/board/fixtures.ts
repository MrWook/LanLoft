import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import type { BoardPostsTable } from '../../src/db/schema/boardPosts'
import { ATTENDEE } from '../tournament/routeHarness'

export const OTHER_ATTENDEE = { ...ATTENDEE, userId: 6, username: 'user2' }

// A post of ATTENDEE as the repository finds it
export const boardPost = (
  overrides: Partial<BoardPostsTable> = {},
): BoardPostsTable => ({
  id: 3,
  userId: ATTENDEE.userId,
  kind: BoardPostKind.LEND,
  title: 'Network cable',
  body: null,
  resolvedAt: null,
  borrowerUserId: null,
  lentAt: null,
  createdAt: new Date('2026-11-21T10:00:00.000Z'),
  ...overrides,
})
