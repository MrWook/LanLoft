<template>
  <LayoutWidget
    :title="$t(`pages.helpDesk.categories.${ticket.category}`)"
    :enable-content-actions="
      canClaimNow || canReleaseNow || canCloseNow || canResetNow
    "
    wrap-title
    class="help-desk-ticket"
    :class="{
      'help-desk-ticket--closed': ticket.status === HelpDeskStatus.CLOSED,
    }"
    data-testid="help-desk-ticket"
  >
    <template #widget-title-prepend>
      <VIcon
        :icon="HELP_DESK_CATEGORIES[ticket.category].icon"
        size="small"
        data-testid="help-desk-category-icon"
      />
    </template>
    <template #widget-header-action>
      <VChip
        :color="STATUS_COLORS[ticket.status]"
        size="small"
        class="mr-2"
        data-testid="help-desk-status"
      >
        {{ $t(`pages.helpDesk.statuses.${ticket.status}`) }}
      </VChip>
    </template>
    <template #widget-content>
      <p class="help-desk-ticket__text" data-testid="help-desk-text">
        {{ ticket.text }}
      </p>
      <!-- A forgotten-password request names who asked and whether an account was found for the name. -->
      <template v-if="ticket.category === HelpDeskCategory.PASSWORD">
        <p class="text-body-2 mt-3 mb-0" data-testid="help-desk-typed-name">
          {{
            $t('pages.helpDesk.passwordRequest.typedName', {
              name: ticket.claimedName ?? '',
            })
          }}
        </p>
        <p
          v-if="ticket.asker.id === null"
          class="text-body-2 mb-0 text-warning"
          data-testid="help-desk-no-user"
        >
          {{ $t('pages.helpDesk.passwordRequest.noUser') }}
        </p>
        <p v-else class="text-body-2 mb-0" data-testid="help-desk-found-user">
          {{
            $t('pages.helpDesk.passwordRequest.foundUser', {
              name: ticket.asker.displayName,
            })
          }}
        </p>
      </template>
      <template v-if="imageSrc">
        <!-- The picture is private, so the route answers only the asker and the duty. -->
        <button
          type="button"
          class="help-desk-ticket__thumbnail mt-3"
          :aria-label="$t('pages.helpDesk.openImage')"
          data-testid="help-desk-thumbnail-open"
          @click="isImageOpen = true"
        >
          <img
            :src="imageSrc"
            alt=""
            loading="lazy"
            data-testid="help-desk-thumbnail"
          />
        </button>
        <VDialog v-model="isImageOpen" max-width="900">
          <img
            :src="imageSrc"
            :alt="$t('pages.helpDesk.imageAlt')"
            class="help-desk-ticket__full"
            data-testid="help-desk-image-full"
            @click="isImageOpen = false"
          />
        </VDialog>
      </template>
      <p class="text-body-2 mt-3 mb-0" data-testid="help-desk-seat">
        {{
          seatText.key === 'noSeat'
            ? $t('pages.helpDesk.noSeat')
            : $t(`pages.helpDesk.${seatText.key}`, seatText.params)
        }}
      </p>
      <p v-if="seatLink" class="text-body-2 mb-0">
        <NuxtLink :to="seatLink" data-testid="help-desk-seat-link">
          {{ $t('pages.helpDesk.showOnPlan') }}
        </NuxtLink>
      </p>
      <p
        v-if="ticket.claimer"
        class="text-body-2 mb-0"
        data-testid="help-desk-claimer"
      >
        {{
          $t('pages.helpDesk.claimedBy', { name: ticket.claimer.displayName })
        }}
      </p>
      <!-- what the duty answered when closing, shown to the asker and to the helpers alike -->
      <div
        v-if="ticket.answer !== null"
        class="help-desk-ticket__answer mt-3"
        data-testid="help-desk-answer"
      >
        <p class="text-caption text-medium-emphasis mb-1">
          {{ $t('pages.helpDesk.answer') }}
        </p>
        <p class="help-desk-ticket__text">{{ ticket.answer }}</p>
      </div>
      <p class="text-caption text-medium-emphasis mt-3 mb-0">
        {{
          $t('pages.helpDesk.askedBy', {
            name: ticket.asker.displayName,
            date: $d(new Date(ticket.createdAt), 'dateDayTime'),
          })
        }}
      </p>
    </template>
    <template #widget-content-action>
      <VBtn
        v-if="canClaimNow"
        :prepend-icon="mdiHandBackRight"
        variant="text"
        :loading="isPending"
        :disabled="isPending"
        data-testid="help-desk-claim"
        @click="$emit('claim')"
      >
        {{ $t('pages.helpDesk.claim') }}
      </VBtn>
      <VBtn
        v-if="canReleaseNow"
        :prepend-icon="mdiUndo"
        variant="text"
        :loading="isPending"
        :disabled="isPending"
        data-testid="help-desk-release"
        @click="$emit('release')"
      >
        {{ $t('pages.helpDesk.release') }}
      </VBtn>
      <VBtn
        v-if="canResetNow"
        :prepend-icon="mdiKeyVariant"
        variant="text"
        :loading="isPending"
        :disabled="isPending"
        data-testid="help-desk-reset-password"
        @click="$emit('resetPassword')"
      >
        {{ $t('pages.helpDesk.resetPassword.button') }}
      </VBtn>
      <VBtn
        v-if="canCloseNow && canAddToFaq"
        :prepend-icon="mdiBookPlus"
        variant="text"
        data-testid="help-desk-close-to-faq"
        @click="$emit('closeToFaq')"
      >
        {{ $t('pages.helpDesk.closeToFaq') }}
      </VBtn>
      <VBtn
        v-if="canCloseNow"
        :prepend-icon="mdiCheck"
        variant="text"
        :loading="isPending"
        :disabled="isPending"
        data-testid="help-desk-close"
        @click="$emit('close')"
      >
        {{ $t('pages.helpDesk.close') }}
      </VBtn>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import {
  mdiBookPlus,
  mdiCheck,
  mdiHandBackRight,
  mdiKeyVariant,
  mdiUndo,
} from '@mdi/js'
import {
  HelpDeskCategory,
  HelpDeskStatus,
  type HelpDeskTicketEntry,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import { HELP_DESK_CATEGORIES } from '~/utils/helpDeskCategories'

interface Props {
  ticket: HelpDeskTicketEntry
  canClaim: boolean
  canRelease?: boolean
  canClose: boolean
  canAddToFaq?: boolean
  // the holder of a forgotten-password request may set the new password
  canResetPassword?: boolean
  // a claim, release or close of this ticket is running
  isPending?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  canRelease: false,
  canAddToFaq: false,
  canResetPassword: false,
  isPending: false,
})
defineEmits<{
  claim: []
  release: []
  close: []
  closeToFaq: []
  resetPassword: []
}>()

const isImageOpen = ref(false)

// The url comes with its /api prefix, but not with the origin of the backend, which differs from the frontend's whenever
// apiUrl is set.
const $config = useRuntimeConfig()
const imageSrc = computed(() =>
  props.ticket.imageUrl === null
    ? null
    : `${$config.public.apiUrl}${props.ticket.imageUrl}`,
)

// The seat the asker has now leads, as the helper walks there. The one of the filing only shows when it differs.
const seatText = computed(() => {
  const { seat, currentSeat } = props.ticket
  if (currentSeat && seat !== null && seat !== currentSeat.label) {
    return {
      key: 'seatMoved' as const,
      params: { asked: seat, now: currentSeat.label },
    }
  }
  const label = currentSeat?.label ?? seat
  return label === null
    ? { key: 'noSeat' as const, params: {} }
    : { key: 'seat' as const, params: { seat: label } }
})

// An asker without a current seat is in the queue only, so there is nothing to show on the plan.
const seatLink = computed(() =>
  props.ticket.currentSeat === null
    ? null
    : `/general/seating?seat=${props.ticket.currentSeat.id}`,
)

const STATUS_COLORS: Record<HelpDeskStatus, string> = {
  [HelpDeskStatus.OPEN]: 'warning',
  [HelpDeskStatus.CLAIMED]: 'info',
  [HelpDeskStatus.CLOSED]: 'success',
}

// a claimed ticket has a holder already, the backend would refuse a second claim
const canClaimNow = computed(
  () => props.canClaim && props.ticket.status === HelpDeskStatus.OPEN,
)
// only a held ticket can be handed back, a closed one is done
const canReleaseNow = computed(
  () => props.canRelease && props.ticket.status === HelpDeskStatus.CLAIMED,
)
// Only a request with a found account has a password to reset, and only while its holder works on it.
const canResetNow = computed(
  () =>
    props.canResetPassword &&
    props.ticket.category === HelpDeskCategory.PASSWORD &&
    props.ticket.status === HelpDeskStatus.CLAIMED &&
    props.ticket.asker.id !== null,
)
const canCloseNow = computed(
  () => props.canClose && props.ticket.status !== HelpDeskStatus.CLOSED,
)
</script>

<style lang="scss" scoped>
.help-desk-ticket__thumbnail {
  display: block;
  padding: 0;
  border: 0;
  background: none;
  cursor: zoom-in;

  img {
    display: block;
    width: 96px;
    height: 96px;
    object-fit: cover;
    border-radius: 4px;
  }
}

.help-desk-ticket__full {
  display: block;
  max-width: 100%;
  max-height: 90vh;
  margin: 0 auto;
  object-fit: contain;
  cursor: zoom-out;
}

.help-desk-ticket--closed {
  // The chip says that the ticket is closed and a dashed border without a shadow sets it apart, while the text keeps its
  // full contrast as a record of what happened.
  border: thin dashed rgba(var(--v-border-color), var(--v-border-opacity));
  box-shadow: none;
}

// the actions of a card the orga may close don't fit into one row, so they wrap instead of cutting off the
// last label
.help-desk-ticket :deep(.v-card-actions) {
  flex-wrap: wrap;
}

.help-desk-ticket__answer {
  padding-inline-start: 12px;
  border-inline-start: 3px solid rgb(var(--v-theme-success));
}

.help-desk-ticket__text {
  margin: 0;
  // keeps the line breaks of the text and breaks long words instead of widening the card
  overflow-wrap: anywhere;
  white-space: pre-line;
}
</style>
