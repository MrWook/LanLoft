<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="helpDesk" />
    </VCol>

    <VCol v-if="$helpDesk.isAllowedToAsk.value" cols="12">
      <LayoutWidget
        :title="$t('pages.helpDesk.form.header')"
        wrap-title
        data-testid="help-desk-form-section"
      >
        <template #widget-content>
          <HelpDeskRequestForm ref="requestForm" @submit="onCreate" />
        </template>
      </LayoutWidget>
    </VCol>

    <VCol cols="12" data-testid="help-desk-mine">
      <h2 class="text-h6 mb-3">{{ $t('pages.helpDesk.mine') }}</h2>
      <LayoutWidgetGrid v-if="$helpDesk.mine.value.length">
        <HelpDeskTicketCard
          v-for="ticket in $helpDesk.mine.value"
          :key="ticket.id"
          :ticket="ticket"
          :can-claim="false"
          :can-close="true"
          @close="$helpDesk.close(ticket.id)"
        />
      </LayoutWidgetGrid>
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
          :can-close="
            $helpDesk.isAllowedToClose.value &&
            ($helpDesk.isAllowedToClaim.value ||
              ticket.asker.id === $user.user.value.userId)
          "
          @claim="$helpDesk.claim(ticket.id)"
          @release="$helpDesk.release(ticket.id)"
          @close="$helpDesk.close(ticket.id)"
          @close-to-faq="faqTicket = ticket"
        />
      </LayoutWidgetGrid>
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
      :is-loading="isAddingToFaq"
      @save="onCloseToFaq"
    />
  </VRow>
</template>

<script lang="ts" setup>
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import DialogFaqQuestion from '~/components/pages/general/helpDesk/DialogFaqQuestion.vue'
import HelpDeskRequestForm from '~/components/pages/general/helpDesk/HelpDeskRequestForm.vue'
import HelpDeskTicketCard from '~/components/pages/general/helpDesk/HelpDeskTicketCard.vue'
import useHelpDesk from '~/composables/pages/general/useHelpDesk'
import useUser from '~/composables/useUser'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import type { HelpDeskTicketEntry } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import type { CreateHelpDeskTicketBodySchema } from '@repo/shared/src/api/general/helpDesk/createHelpDeskTicket.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.party.helpDesk'),
})

const $helpDesk = useHelpDesk()
const $user = useUser()

// the lists sit behind the login, so the browser loads them and the server renders none
onMounted($helpDesk.load)
useLiveUpdates(LiveUpdateTopic.HELP_DESK, $helpDesk.load)

const requestForm = ref<InstanceType<typeof HelpDeskRequestForm>>()

const onCreate = async (body: CreateHelpDeskTicketBodySchema) => {
  const isCreated = await $helpDesk.create(body)
  if (isCreated) {
    requestForm.value?.reset()
  }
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
    const isAdded = await $helpDesk.closeToFaq(
      faqTicket.value.id,
      body.question,
      body.answer,
    )
    if (isAdded) {
      isFaqDialogOpen.value = false
    }
  } finally {
    isAddingToFaq.value = false
  }
}
</script>
