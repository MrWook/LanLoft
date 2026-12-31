import useApiCall from '~/composables/utils/useApiCall'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import usePendingIds from '~/composables/utils/usePendingIds'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import type { CreateBoardPostBodySchema } from '@repo/shared/src/api/general/board/createBoardPost.schema'
import type { EditBoardPostBodySchema } from '@repo/shared/src/api/general/board/editBoardPost.schema'
import type {
  BoardPostEntry,
  ListBoardPayloadSchema,
} from '@repo/shared/src/api/general/board/listBoard.schema'

export default function useBoard() {
  const apiBasePath = '/general/board'
  const messagePath = 'pages.board.messages'
  const $permissions = usePermissions()
  const { user } = useUser()

  const apiList = async () => {
    return await useApiCall<ListBoardPayloadSchema>(apiBasePath, {})
  }

  // every post the server lists, the filter only narrows what the page shows
  const allPosts = ref<BoardPostEntry[]>([])
  // tells the empty list of the first load from a board nobody posted on
  const isLoaded = ref(false)
  const kindFilter = ref<BoardPostKind | null>(null)

  // The last answer, undefined while the first load is on its way, so a first load that failed says so instead of
  // showing an empty list.
  const lastAnswer = shallowRef<ListBoardPayloadSchema | null>()
  const isLoadFailed = useLoadFailed(lastAnswer)

  const newestRequest = useNewestRequest()
  const load = async () => {
    const payload = await newestRequest(apiList)
    if (payload !== undefined) {
      lastAnswer.value = payload
    }
    // An answer older than the newest load is dropped, a failed reload keeps the list that is shown.
    if (payload) {
      allPosts.value = payload.posts
      isLoaded.value = true
    }
  }

  // A resolved post stays as a record of what happened, but below the posts that still ask for something. The sort is
  // stable, so the server's order holds within both groups.
  const posts = computed(() =>
    (kindFilter.value === null
      ? [...allPosts.value]
      : allPosts.value.filter(({ kind }) => kind === kindFilter.value)
    ).sort(
      (a, b) => Number(a.resolvedAt !== null) - Number(b.resolvedAt !== null),
    ),
  )

  // independent of the filter, so a loan is never hidden by looking at another kind
  const myLoans = computed(() => ({
    lent: allPosts.value.filter(
      ({ kind, borrower, author }) =>
        kind === BoardPostKind.LEND &&
        borrower !== null &&
        author.id === user.value.userId,
    ),
    borrowed: allPosts.value.filter(
      ({ kind, borrower }) =>
        kind === BoardPostKind.LEND &&
        borrower !== null &&
        borrower.id === user.value.userId,
    ),
  }))

  // the board shows what the change did, so every change that went through reloads the list
  const changeAndReload = async (request: Promise<unknown>) => {
    const result = await request
    if (!result) {
      return false
    }
    await load()
    return true
  }

  const create = async (body: CreateBoardPostBodySchema) => {
    return await changeAndReload(
      useApiCall(apiBasePath, { method: 'post', body }),
    )
  }

  const update = async (id: number, body: EditBoardPostBodySchema) => {
    return await changeAndReload(
      useApiCall(`${apiBasePath}/${id}`, { method: 'put', body }),
    )
  }

  const remove = async (id: number) => {
    return await changeAndReload(
      useApiCall(`${apiBasePath}/${id}`, { method: 'delete' }),
    )
  }

  // null means the thing is back with its owner
  // The posts whose loan or return is running, so a double tap sends one request and the button shows it.
  const { isPending: isLendPending, run: runLend } = usePendingIds<number>()
  const lend = async (id: number, borrowerUserId: number | null) => {
    return await runLend(id, () =>
      changeAndReload(
        useApiCall(
          `${apiBasePath}/${id}/lend`,
          { method: 'put', body: { borrowerUserId } },
          `${messagePath}.${borrowerUserId === null ? 'returned' : 'lend'}`,
        ),
      ),
    )
  }

  // it only notifies the owner, nothing on the board changes
  // a second tap while the first call runs would send the owner a second push
  const { isPending: isBorrowRequestPending, run: runBorrowRequest } =
    usePendingIds<number>()
  // Each request pushes to the owner and the backend holds a second one back for a few minutes only, so the page marks
  // a sent request as asked for the rest of the visit instead of offering it again.
  // The marks belong to the user who asked, so the next user of the tab, after a logout or a login over an expired
  // session, can ask for the same things.
  const asked = useState<{ userId: number | null; ids: readonly number[] }>(
    'board-borrow-asked',
    () => ({ userId: null, ids: [] }),
  )
  const askedIds = computed(() =>
    asked.value.userId === user.value.userId ? asked.value.ids : [],
  )
  const isBorrowRequested = (id: number) => askedIds.value.includes(id)
  const requestBorrow = async (id: number) => {
    return await runBorrowRequest(id, async () => {
      const response = await useApiCall(
        `${apiBasePath}/${id}/borrow-request`,
        { method: 'post' },
        `${messagePath}.borrowRequest`,
      )
      const isSent = Boolean(response)
      if (isSent && !isBorrowRequested(id)) {
        asked.value = {
          userId: user.value.userId,
          ids: [...askedIds.value, id],
        }
      }
      return isSent
    })
  }

  const isAllowedToAdd = computed(() =>
    $permissions.checkPermissionByRouteName('boardCreate'),
  )
  // the server flags the posts the caller owns or moderates, boardModerate names no route the page could check
  const canEdit = (post: BoardPostEntry) =>
    $permissions.checkPermissionByRouteName('boardEdit') && post.canManage
  // the backend keeps a lent thing's post until it is marked as returned
  const canDelete = (post: BoardPostEntry) =>
    $permissions.checkPermissionByRouteName('boardDelete') &&
    post.canManage &&
    post.borrower === null
  // A lent post can't be deleted until the thing came back, so the page says so where delete would be.
  const isDeleteLockedByLoan = (post: BoardPostEntry) =>
    $permissions.checkPermissionByRouteName('boardDelete') &&
    post.canManage &&
    post.borrower !== null
  // the backend refuses a resolved post, a post of another kind, a borrower that owns the post and a second borrower
  // before the return
  const canLend = (post: BoardPostEntry) =>
    $permissions.checkPermissionByRouteName('boardLend') &&
    post.canManage &&
    post.kind === BoardPostKind.LEND &&
    (post.resolvedAt === null || post.borrower !== null)
  const canRequestBorrow = (post: BoardPostEntry) =>
    $permissions.checkPermissionByRouteName('boardBorrowRequest') &&
    post.kind === BoardPostKind.LEND &&
    post.borrower === null &&
    post.resolvedAt === null &&
    post.author.id !== user.value.userId

  return {
    apiList,
    load,
    isLoaded,
    isLoadFailed,
    allPosts,
    posts,
    kindFilter,
    myLoans,
    create,
    update,
    remove,
    lend,
    isLendPending,
    requestBorrow,
    isBorrowRequestPending,
    isBorrowRequested,
    isAllowedToAdd,
    canEdit,
    canDelete,
    isDeleteLockedByLoan,
    canLend,
    canRequestBorrow,
  }
}
