// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import type { BoardPostEntry } from '@repo/shared/src/api/general/board/listBoard.schema'
import type { AttendeeEntry } from '@repo/shared/src/api/general/attendees/listAttendees.schema'
import { flushPromises } from '@vue/test-utils'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import translateWithParams from '~~/tests/utils/translateWithParams'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { setLiveUpdatesConnected } from '~~/tests/utils/liveUpdates'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from '~/composables/useUser'
import BoardPage from './board.vue'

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
  author: alyx,
  borrower: null,
  lentAt: null,
  canManage: false,
  ...overrides,
})

const attendeeAlyx: AttendeeEntry = {
  ...alyx,
  username: 'alyx',
  clanTag: null,
  steam: null,
  discord: null,
  battleNet: null,
  epic: null,
  seat: null,
  playing: [],
  tournaments: [],
}

const mockList = (posts: BoardPostEntry[]) => {
  vi.mocked(useApiCall).mockImplementation(async (url, options) => {
    if (options.method && options.method !== 'get') {
      return { ok: true }
    }
    return url === '/general/attendees' ? { attendees: [] } : { posts }
  })
}

const render = async () =>
  await renderAsyncComponent(BoardPage, {
    global: { mocks: { $t: translateWithParams } },
  })

describe('board page', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    setLiveUpdatesConnected(false)
    grantPermissions('boardList')
    useUser().user.value.userId = 1
  })

  it('filters by kind', async () => {
    mockList([
      post({ id: 1, kind: BoardPostKind.LOST, title: 'Headset' }),
      post({ id: 2, kind: BoardPostKind.FOUND, title: 'Keys' }),
    ])
    await render()
    await screen.findByText('Headset')
    expect(screen.getByText('Keys')).toBeTruthy()

    await userEvent.click(screen.getByTestId('board-filter-found'))

    await waitFor(() => {
      expect(screen.queryByText('Headset')).toBeNull()
    })
    expect(screen.getByText('Keys')).toBeTruthy()
  })

  it('marks the chosen filter for a screen reader', async () => {
    mockList([post({ id: 1, kind: BoardPostKind.FOUND, title: 'Keys' })])
    await render()
    await screen.findByText('Keys')
    expect(screen.getByTestId('board-filter-all')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByTestId('board-filter-found')).toHaveAttribute(
      'aria-pressed',
      'false',
    )

    await userEvent.click(screen.getByTestId('board-filter-found'))

    await waitFor(() => {
      expect(screen.getByTestId('board-filter-found')).toHaveAttribute(
        'aria-pressed',
        'true',
      )
    })
    expect(screen.getByTestId('board-filter-all')).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('tells that no post matches the filter and offers to show all', async () => {
    mockList([post({ id: 1, kind: BoardPostKind.LOST, title: 'Headset' })])
    await render()
    await screen.findByText('Headset')

    await userEvent.click(screen.getByTestId('board-filter-found'))

    expect(await screen.findByTestId('board-no-match')).toHaveTextContent(
      'pages.board.noMatch',
    )
    expect(screen.queryByText('pages.board.noPosts')).toBeNull()
    await userEvent.click(screen.getByTestId('board-show-all'))
    expect(await screen.findByText('Headset')).toBeTruthy()
  })

  it('tells an empty board apart from a filter without a match', async () => {
    mockList([])
    await render()

    expect(await screen.findByText('pages.board.noPosts')).toBeTruthy()
    expect(screen.queryByTestId('board-no-match')).toBeNull()
  })

  it('sorts the resolved posts last and keeps the order otherwise', async () => {
    mockList([
      post({ id: 1, title: 'Headset', resolvedAt: '2019-11-22T12:00:00.000Z' }),
      post({ id: 2, title: 'Keys' }),
      post({ id: 3, title: 'Mouse' }),
    ])
    await render()
    await screen.findByText('Headset')

    expect(
      screen.getAllByTestId('board-post').map((card) =>
        within(card)
          .getByText(/Headset|Keys|Mouse/)
          .textContent.trim(),
      ),
    ).toEqual(['Keys', 'Mouse', 'Headset'])
  })

  it('shows edit and delete on own posts only (and on all for a moderator)', async () => {
    grantPermissions('boardList', 'boardEdit', 'boardDelete')
    mockList([
      post({ id: 1, title: 'Mine', author: gordon, canManage: true }),
      post({ id: 2, title: 'Theirs', author: alyx }),
    ])
    await render()
    await screen.findByText('Mine')

    const cards = screen.getAllByTestId('board-post')
    expect(within(cards[0]).queryByTestId('button-edit')).toBeTruthy()
    expect(within(cards[0]).queryByTestId('button-delete')).toBeTruthy()
    expect(within(cards[1]).queryByTestId('button-edit')).toBeNull()
    expect(within(cards[1]).queryByTestId('button-delete')).toBeNull()
  })

  it('shows edit and delete on any post the server flags for a moderator', async () => {
    grantPermissions('boardList', 'boardEdit', 'boardDelete')
    mockList([post({ id: 2, title: 'Theirs', author: alyx, canManage: true })])
    await render()
    await screen.findByText('Theirs')

    expect(screen.queryByTestId('button-edit')).toBeTruthy()
    expect(screen.queryByTestId('button-delete')).toBeTruthy()
  })

  it('says that the first load failed and loads again on retry', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    await render()

    expect(await screen.findByTestId('load-failed')).toHaveTextContent(
      'fetch.loadFailed',
    )
    expect(screen.queryByTestId('board-empty')).not.toBeInTheDocument()

    mockList([post({ title: 'Back again' })])
    await userEvent.click(screen.getByTestId('load-failed-retry'))

    expect(await screen.findByText('Back again')).toBeInTheDocument()
  })

  it('names the post on its edit and delete buttons', async () => {
    mockList([post({ title: 'Headset', canManage: true })])
    grantPermissions('boardList', 'boardEdit', 'boardDelete')
    await render()
    await screen.findByText('Headset')

    expect(
      screen.getByRole('button', { name: 'editNamed {"name":"Headset"}' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'removeNamed {"name":"Headset"}' }),
    ).toBeInTheDocument()
  })

  it('sets a resolved post apart with a resolved chip', async () => {
    mockList([
      post({ id: 1, title: 'Done', resolvedAt: '2019-11-22T12:00:00.000Z' }),
      post({ id: 2, title: 'Open' }),
    ])
    await render()
    await screen.findByText('Done')

    const [open, done] = screen.getAllByTestId('board-post')
    expect(within(done).queryByTestId('board-resolved-chip')).toBeTruthy()
    expect(done.classList.contains('board-post--resolved')).toBe(true)
    expect(within(open).queryByTestId('board-resolved-chip')).toBeNull()
    expect(open.classList.contains('board-post--resolved')).toBe(false)
  })

  it("a lend post with a borrower shows 'lent to X since …'", async () => {
    mockList([
      post({
        kind: BoardPostKind.LEND,
        title: 'Cable',
        author: gordon,
        borrower: alyx,
        lentAt: '2019-11-22T11:00:00.000Z',
      }),
    ])
    await render()

    const lent = await screen.findByTestId('board-lent')
    expect(lent.textContent).toContain('pages.board.lentTo')
    expect(lent.textContent).toContain('Alyx')
  })

  it('my loans lists what I lent and what I borrowed', async () => {
    mockList([
      post({
        id: 1,
        kind: BoardPostKind.LEND,
        title: 'Cable',
        author: gordon,
        borrower: alyx,
        lentAt: '2019-11-22T11:00:00.000Z',
      }),
      post({
        id: 2,
        kind: BoardPostKind.LEND,
        title: 'Mouse',
        author: alyx,
        borrower: gordon,
        lentAt: '2019-11-22T11:00:00.000Z',
      }),
    ])
    await render()

    const lent = await screen.findByTestId('board-loans-lent')
    const borrowed = screen.getByTestId('board-loans-borrowed')
    expect(lent.textContent).toContain('Cable')
    expect(borrowed.textContent).toContain('Mouse')
  })

  it('the owner picks the borrower from the attendees and marks it returned', async () => {
    grantPermissions('boardList', 'boardLend')
    mockList([
      post({
        id: 1,
        kind: BoardPostKind.LEND,
        title: 'Cable',
        author: gordon,
        canManage: true,
      }),
      post({
        id: 2,
        kind: BoardPostKind.LEND,
        title: 'Mouse',
        author: gordon,
        canManage: true,
        borrower: alyx,
        lentAt: '2019-11-22T11:00:00.000Z',
      }),
    ])
    await render()
    await screen.findByText('Cable')

    const [free, lent] = screen.getAllByTestId('board-post')
    expect(within(free).queryByTestId('board-lend')).toBeTruthy()
    expect(within(free).queryByTestId('board-return')).toBeNull()
    expect(within(lent).queryByTestId('board-lend')).toBeNull()

    await userEvent.click(within(lent).getByTestId('board-return'))
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByTestId('dialog-confirm-text')).toHaveTextContent(
      'pages.board.returnDialog.text {"title":"Mouse","name":"Alyx"}',
    )
    expect(useApiCall).not.toHaveBeenCalledWith(
      '/general/board/2/lend',
      expect.anything(),
      expect.anything(),
    )
    await userEvent.click(
      dialog.getByRole('button', { name: 'pages.board.returned' }),
    )

    await waitFor(() => {
      expect(useApiCall).toHaveBeenCalledWith(
        '/general/board/2/lend',
        { method: 'put', body: { borrowerUserId: null } },
        'pages.board.messages.returned',
      )
    })
  })

  // Each dialog keeps a board of its own, so when no live update arrives only the page's reload shows the change. The
  // connection counts as up, which stops the poll that would otherwise refresh the page as well.
  it('reloads the list after the post dialog saved, without a live update', async () => {
    setLiveUpdatesConnected(true)
    grantPermissions('boardList', 'boardCreate')
    // a copy per answer, as from the network, so only a reload shows the new post
    let posts = [post({ id: 1, title: 'Headset' })]
    vi.mocked(useApiCall).mockImplementation(async (_url, options) =>
      options.method && options.method !== 'get'
        ? { ok: true }
        : { posts: structuredClone(posts) },
    )
    await render()
    await screen.findByText('Headset')

    await userEvent.click(screen.getByTestId('dialog-open-add'))
    await userEvent.click(
      await screen.findByLabelText('pages.board.dialog.kind'),
    )
    await userEvent.click(
      await screen.findByRole('option', { name: 'pages.board.kinds.lost' }),
    )
    await userEvent.type(
      screen.getByLabelText('pages.board.dialog.title'),
      'Charger',
    )
    posts = [post({ id: 2, title: 'Charger' }), ...posts]
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(await screen.findByText('Charger')).toBeTruthy()
    expect(screen.getAllByTestId('board-post')).toHaveLength(2)
  })

  it('reloads the list after the lend dialog lent the thing, without a live update', async () => {
    setLiveUpdatesConnected(true)
    grantPermissions('boardList', 'boardLend')
    const cable = post({
      id: 1,
      kind: BoardPostKind.LEND,
      title: 'Cable',
      author: gordon,
      canManage: true,
    })
    let posts = [cable]
    vi.mocked(useApiCall).mockImplementation(async (url, options) => {
      if (options.method && options.method !== 'get') {
        return { ok: true }
      }
      return url === '/general/attendees'
        ? { attendees: [attendeeAlyx] }
        : { posts: structuredClone(posts) }
    })
    await render()

    await userEvent.click(await screen.findByTestId('board-lend'))
    await userEvent.click(
      await screen.findByLabelText('pages.board.lendDialog.borrower'),
    )
    await userEvent.click(await screen.findByRole('option', { name: 'Alyx' }))
    posts = [{ ...cable, borrower: alyx, lentAt: '2019-11-22T11:00:00.000Z' }]
    await userEvent.click(
      screen.getByRole('button', { name: 'pages.board.lendDialog.submit' }),
    )

    expect(await screen.findByTestId('board-lent')).toBeTruthy()
  })

  it('opens the borrower picker from the lend button', async () => {
    grantPermissions('boardList', 'boardLend')
    mockList([
      post({
        id: 1,
        kind: BoardPostKind.LEND,
        title: 'Cable',
        author: gordon,
        canManage: true,
      }),
    ])
    await render()

    await userEvent.click(await screen.findByTestId('board-lend'))

    expect(await screen.findByTestId('board-lend-borrower')).toBeTruthy()
  })

  it('ask to borrow shows only on an available lend post of someone else, and only with boardBorrowRequest', async () => {
    const posts = [
      post({ id: 1, kind: BoardPostKind.LEND, title: 'Free', author: alyx }),
      post({ id: 2, kind: BoardPostKind.LEND, title: 'Own', author: gordon }),
      post({
        id: 3,
        kind: BoardPostKind.LEND,
        title: 'Lent',
        author: alyx,
        borrower: gordon,
        lentAt: '2019-11-22T11:00:00.000Z',
      }),
      post({ id: 4, kind: BoardPostKind.OFFER, title: 'Offer', author: alyx }),
    ]
    mockList(posts)
    const view = await render()
    await screen.findByText('Free')
    expect(screen.queryByTestId('board-borrow-request')).toBeNull()
    view.unmount()

    grantPermissions('boardList', 'boardBorrowRequest')
    await render()
    await screen.findByText('Free')

    const cards = screen.getAllByTestId('board-post')
    expect(within(cards[0]).queryByTestId('board-borrow-request')).toBeTruthy()
    expect(within(cards[1]).queryByTestId('board-borrow-request')).toBeNull()
    expect(within(cards[2]).queryByTestId('board-borrow-request')).toBeNull()
    expect(within(cards[3]).queryByTestId('board-borrow-request')).toBeNull()
  })

  it('marks a post as asked once the borrow request went out', async () => {
    grantPermissions('boardList', 'boardBorrowRequest')
    mockList([
      post({ id: 1, kind: BoardPostKind.LEND, title: 'Free', author: alyx }),
    ])
    await render()
    await screen.findByText('Free')

    await userEvent.click(screen.getByTestId('board-borrow-request'))

    const asked = await screen.findByTestId('board-borrow-requested')
    expect(asked).toBeDisabled()
    expect(asked).toHaveTextContent('pages.board.askedToBorrow')
    expect(screen.queryByTestId('board-borrow-request')).toBeNull()
  })

  it('offers the borrow request again when it failed', async () => {
    grantPermissions('boardList', 'boardBorrowRequest')
    mockList([
      post({ id: 1, kind: BoardPostKind.LEND, title: 'Free', author: alyx }),
    ])
    await render()
    await screen.findByText('Free')
    vi.mocked(useApiCall).mockResolvedValueOnce(null)

    await userEvent.click(screen.getByTestId('board-borrow-request'))

    await waitFor(() => {
      expect(screen.getByTestId('board-borrow-request')).toBeEnabled()
    })
    expect(screen.queryByTestId('board-borrow-requested')).toBeNull()
  })

  it('says why a lent post has no delete', async () => {
    grantPermissions('boardList', 'boardDelete')
    mockList([
      post({
        id: 1,
        kind: BoardPostKind.LEND,
        title: 'Cable',
        author: gordon,
        canManage: true,
      }),
      post({
        id: 2,
        kind: BoardPostKind.LEND,
        title: 'Mouse',
        author: gordon,
        canManage: true,
        borrower: alyx,
        lentAt: '2019-11-22T11:00:00.000Z',
      }),
    ])
    await render()
    await screen.findByText('Cable')

    const [free, lent] = screen.getAllByTestId('board-post')
    expect(within(free).queryByTestId('button-delete')).toBeTruthy()
    expect(within(free).queryByTestId('board-delete-locked')).toBeNull()
    expect(within(lent).queryByTestId('button-delete')).toBeNull()
    expect(within(lent).getByTestId('board-delete-locked')).toHaveTextContent(
      'pages.board.deleteLocked',
    )
  })
})

describe('board page highlight', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    setLiveUpdatesConnected(false)
    grantPermissions('boardList')
  })

  it('should mark the post of the highlight query', async () => {
    mockList([
      post({ id: 1, title: 'Headset' }),
      post({ id: 2, title: 'Keys' }),
    ])
    useRoute().query.highlight = '2'

    await render()
    await screen.findByText('Keys')
    await flushPromises()

    const cards = screen.getAllByTestId('board-post')
    expect(cards[1]).toHaveAttribute('data-highlight-id', '2')
    expect(cards[1]).toHaveClass('is-highlighted')
    expect(cards[0]).not.toHaveClass('is-highlighted')
  })

  it('should show all kinds when a highlight is set', async () => {
    mockList([
      post({ id: 1, kind: BoardPostKind.LOST, title: 'Headset' }),
      post({ id: 2, kind: BoardPostKind.FOUND, title: 'Keys' }),
    ])
    useRoute().query.highlight = '1'
    await render()
    await screen.findByText('Headset')
    await userEvent.click(screen.getByTestId('board-filter-found'))
    expect(screen.queryByText('Headset')).toBeNull()

    useRoute().query.highlight = '2'
    await flushPromises()

    expect(screen.getByText('Headset')).toBeTruthy()
  })
})
