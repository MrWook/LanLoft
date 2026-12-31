import useApiCall from '~/composables/utils/useApiCall'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import usePermissions from '~/composables/usePermissions'
import type { CreateHelpDeskTicketBodySchema } from '@repo/shared/src/api/general/helpDesk/createHelpDeskTicket.schema'
import type { HelpDeskTicketEntry } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import type { ListHelpDeskPayloadSchema } from '@repo/shared/src/api/general/helpDesk/listHelpDesk.schema'

export default function useHelpDesk() {
  const apiBasePath = '/general/help-desk'
  const $permissions = usePermissions()

  const isAllowedToAsk = computed(() =>
    $permissions.checkPermissionByRouteName('helpDeskCreate'),
  )
  const isAllowedToSeeQueue = computed(() =>
    $permissions.checkPermissionByRouteName('helpDeskQueue'),
  )
  const isAllowedToClaim = computed(() =>
    $permissions.checkPermissionByRouteName('helpDeskClaim'),
  )

  const isAllowedToClose = computed(() =>
    $permissions.checkPermissionByRouteName('helpDeskClose'),
  )
  const isAllowedToSeeMine = computed(() =>
    $permissions.checkPermissionByRouteName('helpDeskMine'),
  )

  const apiMine = async () => {
    return await useApiCall<ListHelpDeskPayloadSchema>(
      `${apiBasePath}/mine`,
      {},
    )
  }

  const apiQueue = async () => {
    return await useApiCall<ListHelpDeskPayloadSchema>(apiBasePath, {})
  }

  // a failed reload leaves null here, and the shown list stays
  const loadedMine = ref<HelpDeskTicketEntry[] | null>(null)
  const loadedQueue = ref<HelpDeskTicketEntry[] | null>(null)
  const mine = useLastLoaded<HelpDeskTicketEntry[]>(loadedMine, [])
  const queue = useLastLoaded<HelpDeskTicketEntry[]>(loadedQueue, [])
  // tells the empty list of the first load from a desk nobody asked for help
  const isMineLoaded = ref(false)
  const isQueueLoaded = ref(false)

  // the route is behind helpDeskMine, so the call of someone without it would only fail
  // Each list has its own newest request, as one load reads both.
  const newestMine = useNewestRequest()
  const newestQueue = useNewestRequest()
  const loadMine = async () => {
    if (!isAllowedToSeeMine.value) {
      return
    }
    const payload = await newestMine(apiMine)
    if (payload === undefined) {
      return
    }
    loadedMine.value = payload?.tickets ?? null
    if (payload) {
      isMineLoaded.value = true
    }
  }

  // the route is behind helpDeskQueue, so the call of someone without it would only fail
  const loadQueue = async () => {
    if (!isAllowedToSeeQueue.value) {
      return
    }
    const payload = await newestQueue(apiQueue)
    if (payload === undefined) {
      return
    }
    loadedQueue.value = payload?.tickets ?? null
    if (payload) {
      isQueueLoaded.value = true
    }
  }

  const load = async () => {
    await loadMine()
    await loadQueue()
  }

  // both lists show what the change did, so every change that went through reloads them
  const changeAndReload = async (request: Promise<unknown>) => {
    const result = await request
    if (!result) {
      return false
    }
    await load()
    return true
  }

  const create = async (body: CreateHelpDeskTicketBodySchema) => {
    return await changeAndReload(
      useApiCall(
        apiBasePath,
        { method: 'post', body },
        'pages.helpDesk.messages.create',
      ),
    )
  }

  const claim = async (id: number) => {
    return await changeAndReload(
      useApiCall(
        `${apiBasePath}/${id}/claim`,
        { method: 'post' },
        'pages.helpDesk.messages.claim',
      ),
    )
  }

  const release = async (id: number) => {
    return await changeAndReload(
      useApiCall(
        `${apiBasePath}/${id}/release`,
        { method: 'post' },
        'pages.helpDesk.messages.release',
      ),
    )
  }

  const close = async (id: number) => {
    return await changeAndReload(
      useApiCall(
        `${apiBasePath}/${id}/close`,
        { method: 'post' },
        'pages.helpDesk.messages.close',
      ),
    )
  }

  return {
    apiMine,
    apiQueue,
    mine,
    queue,
    isMineLoaded,
    isQueueLoaded,
    loadMine,
    loadQueue,
    load,
    create,
    claim,
    release,
    close,
    isAllowedToAsk,
    isAllowedToSeeQueue,
    isAllowedToClaim,
    isAllowedToClose,
    isAllowedToSeeMine,
  }
}
