import useApiCall from '~/composables/utils/useApiCall'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import usePendingIds from '~/composables/utils/usePendingIds'
import usePermissions from '~/composables/usePermissions'
import useSettings from '~/composables/useSettings'
import type { CreateHelpDeskTicketBodySchema } from '@repo/shared/src/api/general/helpDesk/createHelpDeskTicket.schema'
import type {
  HelpDeskCloseBody,
  HelpDeskTicketEntry,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import type { ResetPasswordPayload } from '@repo/shared/src/api/general/helpDesk/resetPassword.schema'
import type { AddFaqQuestionBodySchema } from '@repo/shared/src/api/markup/addFaqQuestion.schema'
import type { ListHelpDeskPayloadSchema } from '@repo/shared/src/api/general/helpDesk/listHelpDesk.schema'

export default function useHelpDesk() {
  const apiBasePath = '/general/help-desk'
  const $permissions = usePermissions()
  const { settings } = useSettings()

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
  const isAllowedToAddFaq = computed(() =>
    $permissions.checkPermissionByRouteName('faqQuestionAdd'),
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

  // A failed reload leaves null here, and the shown list stays. Undefined is the first load still on its way.
  const loadedMine = ref<HelpDeskTicketEntry[] | null | undefined>(undefined)
  const loadedQueue = ref<HelpDeskTicketEntry[] | null | undefined>(undefined)
  const mine = useLastLoaded<HelpDeskTicketEntry[]>(loadedMine, [])
  const queue = useLastLoaded<HelpDeskTicketEntry[]>(loadedQueue, [])
  // A first load that failed says so instead of claiming that nobody asked for help.
  const isMineLoadFailed = useLoadFailed(loadedMine)
  const isQueueLoadFailed = useLoadFailed(loadedQueue)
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

  // The ticket goes up as multipart, as the picture is a file part beside the two fields.
  const create = async (
    body: CreateHelpDeskTicketBodySchema,
    image: File | null = null,
  ) => {
    const formData = new FormData()
    formData.append('category', body.category)
    formData.append('text', body.text)
    if (image) {
      formData.append('image', image)
    }
    return await changeAndReload(
      useApiCall(
        apiBasePath,
        { method: 'post', body: formData },
        'pages.helpDesk.messages.create',
      ),
    )
  }

  // The tickets whose claim, release or close is running, so a double click sends one request and the card shows it.
  const { isPending: isTicketPending, run: runForTicket } =
    usePendingIds<number>()

  const changeTicket = async (
    id: number,
    action: 'claim' | 'release' | 'close',
    body?: HelpDeskCloseBody,
  ) => {
    return await runForTicket(id, () =>
      changeAndReload(
        useApiCall(
          `${apiBasePath}/${id}/${action}`,
          { method: 'post', ...(body && { body }) },
          `pages.helpDesk.messages.${action}`,
        ),
      ),
    )
  }

  const claim = async (id: number) => {
    return await changeTicket(id, 'claim')
  }

  const release = async (id: number) => {
    return await changeTicket(id, 'release')
  }

  // The answer is the duty's word to the asker; without one the request has no body, as before.
  const close = async (id: number, answer?: string) => {
    return await changeTicket(
      id,
      'close',
      answer === undefined ? undefined : { answer },
    )
  }

  // The reset closes the ticket, so the lists reload. The password comes back once and is kept nowhere else, so the
  // caller shows it right away. Null when the request failed or is already running.
  const resetPassword = async (id: number) => {
    const password = await runForTicket(id, async () => {
      const payload = await useApiCall<ResetPasswordPayload>(
        `${apiBasePath}/${id}/reset-password`,
        { method: 'post' },
        'pages.helpDesk.messages.resetPassword',
      )
      if (!payload) {
        return null
      }
      await load()
      return payload.password
    })
    return password === false ? null : password
  }

  // The question goes first, so a ticket is never closed with its answer lost. A failed close after the append reports
  // addedNotClosed, as the ticket is still open and the question already in the FAQ; the close shows its own error.
  const closeToFaq = async (
    id: number,
    question: string,
    answer: string,
  ): Promise<'notAdded' | 'addedNotClosed' | 'closed'> => {
    const body: AddFaqQuestionBodySchema = {
      language: settings.value.config.language,
      question,
      answer,
    }
    // The path has no success text on purpose, so only the toast of the close tells the user that it worked.
    const isAdded = await useApiCall(
      '/markup/faq/questions',
      { method: 'post', body },
      'pages.helpDesk.messages.closeToFaq',
    )
    if (!isAdded) {
      return 'notAdded'
    }
    const isClosed = await close(id, answer)
    return isClosed ? 'closed' : 'addedNotClosed'
  }

  return {
    apiMine,
    apiQueue,
    mine,
    queue,
    isMineLoaded,
    isQueueLoaded,
    isMineLoadFailed,
    isQueueLoadFailed,
    isTicketPending,
    loadMine,
    loadQueue,
    load,
    create,
    claim,
    release,
    close,
    closeToFaq,
    resetPassword,
    isAllowedToAsk,
    isAllowedToSeeQueue,
    isAllowedToClaim,
    isAllowedToClose,
    isAllowedToAddFaq,
    isAllowedToSeeMine,
  }
}
