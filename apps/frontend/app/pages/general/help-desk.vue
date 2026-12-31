<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="helpDesk" />
    </VCol>

    <VCol v-if="$replies.isAllowedToManage.value" cols="12">
      <VBtn
        :prepend-icon="mdiMessageTextOutline"
        variant="tonal"
        data-testid="help-desk-saved-answers"
        @click="isRepliesDialogOpen = true"
      >
        {{ $t('pages.helpDesk.savedAnswers.button') }}
      </VBtn>
    </VCol>

    <VCol v-if="$helpDesk.isAllowedToAsk.value" cols="12">
      <LayoutWidget
        :title="$t('pages.helpDesk.form.header')"
        wrap-title
        data-testid="help-desk-form-section"
      >
        <template #widget-content>
          <HelpDeskRequestForm :on-send="$helpDesk.create" />
        </template>
      </LayoutWidget>
    </VCol>

    <VCol
      v-if="$helpDesk.isAllowedToSeeMine.value"
      cols="12"
      data-testid="help-desk-mine"
    >
      <h2 class="text-h6 mb-3">{{ $t('pages.helpDesk.mine') }}</h2>
      <LayoutWidgetGrid v-if="$helpDesk.mine.value.length">
        <HelpDeskTicketCard
          v-for="ticket in $helpDesk.mine.value"
          :key="ticket.id"
          :ticket="ticket"
          :can-claim="false"
          :can-close="true"
          :is-pending="$helpDesk.isTicketPending(ticket.id)"
          @close="askClose(ticket)"
        />
      </LayoutWidgetGrid>
      <LoadFailed
        v-else-if="$helpDesk.isMineLoadFailed.value"
        :on-retry="$helpDesk.loadMine"
      />
      <p
        v-else-if="$helpDesk.isMineLoaded.value"
        class="text-medium-emphasis"
        data-testid="help-desk-mine-empty"
      >
        {{ $t('pages.helpDesk.noneMine') }}
      </p>
    </VCol>

    <VCol
      v-if="$helpDesk.isAllowedToSeeQueue.value"
      cols="12"
      data-testid="help-desk-queue"
    >
      <h2 class="text-h6 mb-3">{{ $t('pages.helpDesk.queue') }}</h2>
      <LayoutWidgetGrid v-if="$helpDesk.queue.value.length">
        <HelpDeskTicketCard
          v-for="ticket in $helpDesk.queue.value"
          :key="ticket.id"
          :ticket="ticket"
          :can-claim="$helpDesk.isAllowedToClaim.value"
          :can-add-to-faq="$helpDesk.isAllowedToAddFaq.value"
          :can-release="$helpDesk.isAllowedToClaim.value"
          :can-reset-password="isOwnClaim(ticket)"
          :is-pending="$helpDesk.isTicketPending(ticket.id)"
          :can-close="
            $helpDesk.isAllowedToClose.value &&
            ($helpDesk.isAllowedToClaim.value ||
              ticket.asker.id === $user.user.value.userId)
          "
          @claim="$helpDesk.claim(ticket.id)"
          @release="onRelease(ticket)"
          @close="onCloseFromQueue(ticket)"
          @close-to-faq="faqTicket = ticket"
          @reset-password="onResetPassword(ticket)"
        />
      </LayoutWidgetGrid>
      <LoadFailed
        v-else-if="$helpDesk.isQueueLoadFailed.value"
        :on-retry="$helpDesk.loadQueue"
      />
      <p
        v-else-if="$helpDesk.isQueueLoaded.value"
        class="text-medium-emphasis"
        data-testid="help-desk-queue-empty"
      >
        {{ $t('pages.helpDesk.noneQueue') }}
      </p>
    </VCol>

    <DialogFaqQuestion
      v-if="faqTicket"
      v-model="isFaqDialogOpen"
      :ticket-text="faqTicket.text"
      :claimer="otherClaimer(faqTicket)"
      :is-loading="isAddingToFaq"
      @save="onCloseToFaq"
    />

    <DialogResetPassword
      v-if="resetPassword"
      v-model="isResetPasswordOpen"
      :password="resetPassword.password"
      :name="resetPassword.name"
    />

    <DialogHelpDeskReplies
      v-if="$replies.isAllowedToManage.value"
      v-model="isRepliesDialogOpen"
    />

    <DialogHelpDeskClose
      v-if="answerTicket"
      v-model="isAnswerDialogOpen"
      :claimer="otherClaimer(answerTicket)"
      :is-loading="isClosingWithAnswer"
      @save="onCloseWithAnswer"
    />

    <DialogConfirm
      v-model="isCloseDialogOpen"
      :data="closeDialogData"
      :title="$t('pages.helpDesk.closeDialog.header')"
      :text="
        closeClaimer === undefined
          ? $t('pages.helpDesk.closeDialog.text')
          : `${$t('pages.helpDesk.claimedByOther', { name: closeClaimer })} ${$t('pages.helpDesk.closeDialog.text')}`
      "
      :confirm-text="$t('pages.helpDesk.close')"
      confirm-color="primary"
      @confirm="onConfirmClose"
    />

    <DialogConfirm
      v-model="isReleaseDialogOpen"
      :data="releaseDialogData"
      :title="$t('pages.helpDesk.releaseDialog.header')"
      :text="
        $t('pages.helpDesk.releaseDialog.text', { name: releaseClaimer ?? '' })
      "
      :confirm-text="$t('pages.helpDesk.release')"
      confirm-color="primary"
      @confirm="onConfirmRelease"
    />
  </VRow>
</template>

<script lang="ts" setup>
import { mdiMessageTextOutline } from '@mdi/js'
import LoadFailed from '~/components/common/LoadFailed.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import DialogHelpDeskClose from '~/components/dialogs/pages/DialogHelpDeskClose.vue'
import DialogHelpDeskReplies from '~/components/dialogs/pages/DialogHelpDeskReplies.vue'
import DialogFaqQuestion from '~/components/pages/general/helpDesk/DialogFaqQuestion.vue'
import DialogResetPassword from '~/components/pages/general/helpDesk/DialogResetPassword.vue'
import HelpDeskRequestForm from '~/components/pages/general/helpDesk/HelpDeskRequestForm.vue'
import HelpDeskTicketCard from '~/components/pages/general/helpDesk/HelpDeskTicketCard.vue'
import useHelpDeskReplies from '~/composables/admin/useHelpDeskReplies'
import useHelpDesk from '~/composables/pages/general/useHelpDesk'
import useUser from '~/composables/useUser'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import type { HelpDeskTicketEntry } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.party.helpDesk')),
})

const $helpDesk = useHelpDesk()
const $user = useUser()
const $replies = useHelpDeskReplies()

// The orga keeps the saved answers in a dialog, since the settings page is not theirs.
const isRepliesDialogOpen = ref(false)

// the lists sit behind the login, so the browser loads them and the server renders none
onMounted($helpDesk.load)
// the asker's current seat comes with the tickets, so a move on the plan changes them too
useLiveUpdates(
  [LiveUpdateTopic.HELP_DESK, LiveUpdateTopic.SEATING],
  $helpDesk.load,
)

// A closed ticket can't be opened again, so a slip of the button would leave the asker to file the problem anew
const {
  isConfirmDialogOpen: isCloseDialogOpen,
  confirmDialogData: closeDialogData,
  onDelete: askClose,
} = useConfirmationDialog<HelpDeskTicketEntry>()
const onConfirmClose = async (ticket: HelpDeskTicketEntry) => {
  await $helpDesk.close(ticket.id)
}

// The duty's close of someone else's ticket may carry an answer, so it opens the dialog with the saved answers. The
// asker's withdrawal, in the list of their own or in the queue, has no answer to give and keeps the plain question.
const onCloseFromQueue = (ticket: HelpDeskTicketEntry) => {
  if (
    $helpDesk.isAllowedToClaim.value &&
    ticket.asker.id !== $user.user.value.userId
  ) {
    answerTicket.value = ticket
    return
  }
  askClose(ticket)
}

// The ticket the dialog is about. The dialog is built when a ticket is picked, so its field starts empty.
const answerTicket = ref<HelpDeskTicketEntry>()
const isAnswerDialogOpen = ref(false)
watch(answerTicket, (ticket) => {
  isAnswerDialogOpen.value = ticket !== undefined
})
watch(isAnswerDialogOpen, (isOpen) => {
  if (!isOpen) {
    answerTicket.value = undefined
  }
})

// A second click while the request runs would close the ticket twice.
const isClosingWithAnswer = ref(false)
const onCloseWithAnswer = async (answer: string | undefined) => {
  if (!answerTicket.value || isClosingWithAnswer.value) {
    return
  }
  isClosingWithAnswer.value = true
  try {
    const isClosed = await $helpDesk.close(answerTicket.value.id, answer)
    if (isClosed) {
      isAnswerDialogOpen.value = false
    }
  } finally {
    isClosingWithAnswer.value = false
  }
}

// The backend lets only the holder of the request reset the password, so the button shows for no one else.
const isOwnClaim = (ticket: HelpDeskTicketEntry) =>
  $helpDesk.isAllowedToClaim.value &&
  ticket.claimer?.id === $user.user.value.userId

// The new password lives only in the dialog, so closing it drops the password for good.
const resetPassword = ref<{ password: string; name: string }>()
const isResetPasswordOpen = ref(false)
watch(isResetPasswordOpen, (isOpen) => {
  if (!isOpen) {
    resetPassword.value = undefined
  }
})
const onResetPassword = async (ticket: HelpDeskTicketEntry) => {
  const password = await $helpDesk.resetPassword(ticket.id)
  if (password === null) {
    return
  }
  resetPassword.value = { password, name: ticket.asker.displayName }
  isResetPasswordOpen.value = true
}

// The helper who holds a ticket may already be on the way to the seat, so closing or handing back their ticket names
// them first.
const otherClaimer = (ticket: HelpDeskTicketEntry | undefined) => {
  if (!ticket?.claimer || ticket.claimer.id === $user.user.value.userId) {
    return undefined
  }
  return ticket.claimer.displayName
}
const closeClaimer = computed(() => otherClaimer(closeDialogData.value))

const {
  isConfirmDialogOpen: isReleaseDialogOpen,
  confirmDialogData: releaseDialogData,
  onDelete: askRelease,
} = useConfirmationDialog<HelpDeskTicketEntry>()
const releaseClaimer = computed(() => otherClaimer(releaseDialogData.value))
// The own claim goes back without a question, it is only the helper's own plan that changes.
const onRelease = async (ticket: HelpDeskTicketEntry) => {
  if (otherClaimer(ticket) === undefined) {
    await $helpDesk.release(ticket.id)
    return
  }
  askRelease(ticket)
}
const onConfirmRelease = async (ticket: HelpDeskTicketEntry) => {
  await $helpDesk.release(ticket.id)
}

// The ticket the dialog is about. The dialog is built when a ticket is picked, so its form starts from that ticket.
const faqTicket = ref<HelpDeskTicketEntry>()
const isFaqDialogOpen = ref(false)
watch(faqTicket, (ticket) => {
  isFaqDialogOpen.value = ticket !== undefined
})
watch(isFaqDialogOpen, (isOpen) => {
  if (!isOpen) {
    faqTicket.value = undefined
  }
})

// A second click while the request runs would append the question twice.
const isAddingToFaq = ref(false)
const onCloseToFaq = async (body: { question: string; answer: string }) => {
  if (!faqTicket.value || isAddingToFaq.value) {
    return
  }
  isAddingToFaq.value = true
  try {
    const result = await $helpDesk.closeToFaq(
      faqTicket.value.id,
      body.question,
      body.answer,
    )
    // Once the question is in the FAQ the dialog goes, also when the close failed: a second save would append it again,
    // and the ticket stays in the list for a plain close.
    switch (result) {
      case 'notAdded':
        break
      case 'addedNotClosed':
      case 'closed':
        isFaqDialogOpen.value = false
        break
      default: {
        const unhandled: never = result
        throw new Error(`Unhandled result ${String(unhandled)}`)
      }
    }
  } finally {
    isAddingToFaq.value = false
  }
}
</script>
