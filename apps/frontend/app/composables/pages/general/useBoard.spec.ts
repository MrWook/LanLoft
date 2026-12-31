import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import type { BoardPostEntry } from '@repo/shared/src/api/general/board/listBoard.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from '~/composables/useUser'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useBoard from './useBoard'

vi.mock('~/composables/utils/useApiCall')

const gordon = { id: 1, displayName: 'Gordon' }
const alyx = { id: 2, displayName: 'Alyx' }

const post = (overrides: Partial<BoardPostEntry>): BoardPostEntry => ({
  id: 1,
  kind: BoardPostKind.LOST,
  title: 'Headset',
  body: null,
  resolvedAt: null,
  createdAt: '2019-11-22T10:00:00.000Z',
  author: gordon,
  borrower: null,
  lentAt: null,
  canManage: false,
  ...overrides,
})

const ownLend = post({
  id: 1,
  kind: BoardPostKind.LEND,
  author: gordon,
  canManage: true,
})
const lentByMe = post({
  id: 2,
  kind: BoardPostKind.LEND,
  author: gordon,
  canManage: true,
  borrower: alyx,
  lentAt: '2019-11-22T11:00:00.000Z',
})
const borrowedByMe = post({
  id: 3,
  kind: BoardPostKind.LEND,
  author: alyx,
  borrower: gordon,
  lentAt: '2019-11-22T11:00:00.000Z',
})
const found = post({ id: 4, kind: BoardPostKind.FOUND, author: alyx })

// The first request answers only when the test says so, every later one at once.
const holdFirstAnswer = () => {
  let answer: (value: unknown) => void = vi.fn()
  vi.mocked(useApiCall).mockReturnValueOnce(
    new Promise((resolve) => {
      answer = resolve
    }),
  )
  return (value: unknown) => {
    answer(value)
  }
}

describe('useBoard', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    vi.mocked(useApiCall).mockResolvedValue({
      posts: [ownLend, lentByMe, borrowedByMe, found],
    })
    useUser().user.value.userId = 1
  })

  it('should load the posts', async () => {
    const $board = useBoard()
    await $board.load()

    expect(useApiCall).toHaveBeenCalledWith('/general/board', {})
    expect($board.posts.value).toHaveLength(4)
    expect($board.isLoaded.value).toBe(true)
  })

  it('should tell a first load that failed from a reload that failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const $board = useBoard()
    expect($board.isLoadFailed.value).toBe(false)

    await $board.load()
    expect($board.isLoadFailed.value).toBe(true)
    expect($board.isLoaded.value).toBe(false)

    vi.mocked(useApiCall).mockResolvedValue({ posts: [ownLend] })
    await $board.load()
    expect($board.isLoadFailed.value).toBe(false)

    vi.mocked(useApiCall).mockResolvedValue(null)
    await $board.load()
    expect($board.isLoadFailed.value).toBe(false)
  })

  it('should keep the posts when a reload fails', async () => {
    const $board = useBoard()
    await $board.load()
    vi.mocked(useApiCall).mockResolvedValue(null)
    await $board.load()

    expect($board.posts.value).toHaveLength(4)
  })

  it('should drop an older answer that arrives after a newer one', async () => {
    const answerFirst = holdFirstAnswer()
    vi.mocked(useApiCall).mockResolvedValue({ posts: [ownLend] })
    const $board = useBoard()

    const first = $board.load()
    await $board.load()
    answerFirst({ posts: [ownLend, lentByMe] })
    await first

    expect($board.posts.value).toEqual([ownLend])
  })

  it('should filter by kind', async () => {
    const $board = useBoard()
    await $board.load()

    $board.kindFilter.value = BoardPostKind.FOUND
    expect($board.posts.value).toEqual([found])

    $board.kindFilter.value = null
    expect($board.posts.value).toHaveLength(4)
  })

  it('should list what I lent and what I borrowed whatever the filter is', async () => {
    const $board = useBoard()
    await $board.load()
    $board.kindFilter.value = BoardPostKind.FOUND

    expect($board.myLoans.value).toEqual({
      lent: [lentByMe],
      borrowed: [borrowedByMe],
    })
  })

  it('should create, then reload', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce({ id: 9 })
    const $board = useBoard()

    const body = { kind: BoardPostKind.OFFER, title: 'Cable', body: '' }
    expect(await $board.create(body)).toBe(true)

    expect(useApiCall).toHaveBeenNthCalledWith(1, '/general/board', {
      method: 'post',
      body,
    })
    expect(useApiCall).toHaveBeenNthCalledWith(2, '/general/board', {})
  })

  it('should update, then reload', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(true)
    const $board = useBoard()

    const body = {
      kind: BoardPostKind.LOST,
      title: 'Headset',
      body: '',
      resolved: true,
    }
    expect(await $board.update(4, body)).toBe(true)

    expect(useApiCall).toHaveBeenNthCalledWith(1, '/general/board/4', {
      method: 'put',
      body,
    })
    expect(useApiCall).toHaveBeenCalledTimes(2)
  })

  it('should remove, then reload', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(true)
    const $board = useBoard()

    expect(await $board.remove(4)).toBe(true)

    expect(useApiCall).toHaveBeenNthCalledWith(1, '/general/board/4', {
      method: 'delete',
    })
    expect(useApiCall).toHaveBeenCalledTimes(2)
  })

  it('should not reload when a change failed', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    const $board = useBoard()

    expect(await $board.remove(4)).toBe(false)
    expect(useApiCall).toHaveBeenCalledOnce()
  })

  it('should lend to a borrower and take it back', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)
    const $board = useBoard()

    expect(await $board.lend(1, 2)).toBe(true)
    expect(useApiCall).toHaveBeenNthCalledWith(
      1,
      '/general/board/1/lend',
      { method: 'put', body: { borrowerUserId: 2 } },
      'pages.board.messages.lend',
    )

    await $board.lend(1, null)
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/board/1/lend',
      { method: 'put', body: { borrowerUserId: null } },
      'pages.board.messages.returned',
    )
  })

  it('should ask to borrow without reloading', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)
    const $board = useBoard()

    expect(await $board.requestBorrow(3)).toBe(true)

    expect(useApiCall).toHaveBeenCalledExactlyOnceWith(
      '/general/board/3/borrow-request',
      { method: 'post' },
      'pages.board.messages.borrowRequest',
    )
  })

  it('should remember a sent borrow request and not a failed one', async () => {
    const $board = useBoard()
    vi.mocked(useApiCall).mockResolvedValueOnce(null)

    await $board.requestBorrow(3)
    expect($board.isBorrowRequested(3)).toBe(false)

    vi.mocked(useApiCall).mockResolvedValueOnce(true)
    await $board.requestBorrow(3)
    expect($board.isBorrowRequested(3)).toBe(true)
    expect(useBoard().isBorrowRequested(3)).toBe(true)
    expect($board.isBorrowRequested(4)).toBe(false)
  })

  it('should forget the borrow requests of another user of the tab', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)
    await useBoard().requestBorrow(3)

    useUser().user.value.userId = 2
    const $board = useBoard()
    expect($board.isBorrowRequested(3)).toBe(false)

    await $board.requestBorrow(5)
    expect($board.isBorrowRequested(5)).toBe(true)
    useUser().user.value.userId = 1
    expect(useBoard().isBorrowRequested(3)).toBe(false)
    expect(useBoard().isBorrowRequested(5)).toBe(false)
  })

  it('should send a borrow request only once while the first one runs', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)
    const $board = useBoard()

    const first = $board.requestBorrow(3)
    expect($board.isBorrowRequestPending(3)).toBe(true)
    expect(await $board.requestBorrow(3)).toBe(false)
    await first

    expect(useApiCall).toHaveBeenCalledTimes(1)
    expect($board.isBorrowRequestPending(3)).toBe(false)
  })

  describe('permissions', () => {
    it('should show edit and delete on the posts the server flags as manageable', () => {
      grantPermissions('boardEdit', 'boardDelete')
      const $board = useBoard()

      expect($board.canEdit(ownLend)).toBe(true)
      expect($board.canDelete(ownLend)).toBe(true)
      expect($board.canEdit(found)).toBe(false)
      expect($board.canDelete(found)).toBe(false)
      // a moderator gets the flag on every post
      expect($board.canEdit({ ...found, canManage: true })).toBe(true)
      expect($board.canDelete({ ...found, canManage: true })).toBe(true)
    })

    it('should not offer to delete a post whose thing is lent out', () => {
      grantPermissions('boardDelete')
      const $board = useBoard()

      expect($board.canDelete(lentByMe)).toBe(false)
      expect($board.isDeleteLockedByLoan(lentByMe)).toBe(true)
      expect($board.isDeleteLockedByLoan(ownLend)).toBe(false)
      expect($board.isDeleteLockedByLoan(borrowedByMe)).toBe(false)
    })

    it('should need the route permission as well', () => {
      grantPermissions('boardList')
      const $board = useBoard()

      expect($board.canEdit(ownLend)).toBe(false)
      expect($board.canDelete(ownLend)).toBe(false)
    })

    it('should let the owner lend an open lend post', () => {
      grantPermissions('boardLend')
      const $board = useBoard()

      expect($board.canLend(ownLend)).toBe(true)
      expect($board.canLend(lentByMe)).toBe(true)
      expect($board.canLend(borrowedByMe)).toBe(false)
      expect($board.canLend(post({ kind: BoardPostKind.LOST }))).toBe(false)
      expect(
        $board.canLend(
          post({ ...ownLend, resolvedAt: '2019-11-22T12:00:00Z' }),
        ),
      ).toBe(false)
    })

    it('should offer to borrow only an available lend post of someone else', () => {
      grantPermissions('boardBorrowRequest')
      const $board = useBoard()
      const free = post({ id: 5, kind: BoardPostKind.LEND, author: alyx })

      expect($board.canRequestBorrow(free)).toBe(true)
      expect($board.canRequestBorrow(ownLend)).toBe(false)
      expect($board.canRequestBorrow(borrowedByMe)).toBe(false)
      expect($board.canRequestBorrow(found)).toBe(false)
      expect(
        $board.canRequestBorrow(
          post({ ...free, resolvedAt: '2019-11-22T12:00:00Z' }),
        ),
      ).toBe(false)

      grantPermissions()
      expect($board.canRequestBorrow(free)).toBe(false)
    })
  })
})
