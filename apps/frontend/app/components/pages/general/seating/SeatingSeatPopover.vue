<template>
  <VCard class="seat-popover" data-testid="seat-popover-card">
    <VCardText>
      <p v-if="!seat.occupant" class="text-subtitle-1">
        {{ $t('pages.seating.free', { label: seat.label }) }}
      </p>
      <template v-else>
        <p class="text-caption">
          {{ $t('pages.seating.seat', { label: seat.label }) }}
        </p>
        <p class="text-subtitle-1 font-weight-medium">
          {{ occupantName(seat.occupant) }}
          <PresenceDot :user-id="seat.occupant.id" />
        </p>
      </template>

      <VAutocomplete
        v-if="isAllowedToAssign && !seat.occupant"
        v-model="userId"
        class="mt-3"
        :items="userOptions"
        item-props
        :custom-filter="matchesUser"
        :label="$t('pages.seating.attendee')"
        density="compact"
        hide-details
        auto-select-first
      />
      <p
        v-if="pickedUser?.seatLabel"
        class="text-caption mt-2"
        data-testid="seat-assign-moves"
      >
        {{
          $t('pages.seating.assignMoves', {
            name: pickedUser.name,
            label: pickedUser.seatLabel,
          })
        }}
      </p>
      <p
        v-if="actions.includes('sitHere') && ownSeatLabel"
        class="text-caption mt-2"
        data-testid="seat-move-hint"
      >
        {{ $t('pages.seating.moveHint', { label: ownSeatLabel }) }}
      </p>

      <p
        v-if="isConfirmingClear && seat.occupant"
        id="seat-clear-confirm-text"
        class="mt-3"
        data-testid="seat-clear-confirm"
      >
        {{
          $t('pages.seating.clearConfirm.text', {
            name: occupantName(seat.occupant),
            label: seat.label,
          })
        }}
      </p>

      <ul
        v-if="requests.length"
        class="seat-popover__requests mt-3"
        data-testid="seat-requests"
      >
        <li
          v-for="request in requests"
          :key="request.id"
          class="seat-popover__request"
          data-testid="seat-request"
        >
          <p class="text-caption mb-0">
            {{ $t(`pages.helpDesk.categories.${request.category}`) }},
            {{ request.asker.displayName }},
            {{ $t(`pages.helpDesk.statuses.${request.status}`) }}
          </p>
          <p class="seat-popover__request-text mb-0">{{ request.text }}</p>
          <VBtn
            v-if="canClaim && request.status === HelpDeskStatus.OPEN"
            size="small"
            variant="text"
            data-testid="seat-request-claim"
            @click="$emit('claimRequest', request.id)"
          >
            {{ $t('pages.helpDesk.claim') }}
          </VBtn>
        </li>
      </ul>
    </VCardText>
    <VCardActions v-if="isConfirmingClear">
      <VSpacer />
      <VBtn
        ref="cancelClear"
        aria-describedby="seat-clear-confirm-text"
        @click="isConfirmingClear = false"
      >
        {{ $t('pages.seating.clearConfirm.cancel') }}
      </VBtn>
      <VBtn
        color="error"
        variant="flat"
        aria-describedby="seat-clear-confirm-text"
        @click="onClear"
      >
        {{ $t('pages.seating.clearConfirm.confirm') }}
      </VBtn>
    </VCardActions>
    <VCardActions v-else-if="actions.length">
      <VSpacer />
      <OfflineLock v-if="actions.includes('sitHere')">
        <VBtn
          color="primary"
          variant="flat"
          :disabled="isOffline"
          data-testid="seat-sit-here"
          @click="$emit('checkIn', seatId)"
        >
          {{
            $t(
              ownSeatLabel ? 'pages.seating.moveHere' : 'pages.seating.sitHere',
            )
          }}
        </VBtn>
      </OfflineLock>
      <VBtn v-if="actions.includes('leave')" @click="$emit('leave')">
        {{ $t('pages.seating.leave') }}
      </VBtn>
      <VBtn
        v-if="actions.includes('assign')"
        color="primary"
        variant="flat"
        :disabled="userId === null"
        @click="onAssign"
      >
        {{ $t('pages.seating.assign') }}
      </VBtn>
      <VBtn v-if="actions.includes('clear')" color="error" @click="askToClear">
        {{ $t('pages.seating.clear') }}
      </VBtn>
    </VCardActions>
  </VCard>
</template>

<script lang="ts" setup>
import { nextTick, type ComponentPublicInstance } from 'vue'
import {
  HelpDeskStatus,
  type HelpDeskTicketEntry,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import PresenceDot from '~/components/PresenceDot.vue'
import OfflineLock from '~/components/common/OfflineLock.vue'
import useOnlineState from '~/composables/useOnlineState'
import { occupantName, type DraftSeat } from '~/utils/seating/draft'
import type { SeatingAttendee } from '~/utils/seating/attendees'

interface Props {
  seat: DraftSeat
  ownUserId: number | null
  isAllowedToCheckIn: boolean
  isAllowedToAssign: boolean
  // the label of the viewer's own seat, as sitting down elsewhere moves them from it
  ownSeatLabel?: string | null
  // the attendees the desk can seat, in the order to offer them, each with the seat they hold
  users: readonly SeatingAttendee[]
  // the unclosed help requests of the asker's seat, for the staff who handle them
  requests?: readonly HelpDeskTicketEntry[]
  canClaim?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  ownSeatLabel: null,
  requests: () => [],
  canClaim: false,
})
const $emit = defineEmits<{
  checkIn: [seatId: number]
  leave: []
  assign: [seatId: number, userId: number]
  clear: [seatId: number, occupantUserId: number]
  claimRequest: [ticketId: number]
}>()

const { isOffline } = useOnlineState()

// the public page shows stored seats only, which all have an id
const seatId = computed(() => props.seat.id ?? 0)

const isOwn = computed(
  () => props.ownUserId !== null && props.seat.occupant?.id === props.ownUserId,
)

// What the viewer may do here: sit on a free seat or leave their own, and at the desk seat someone on a free seat or
// clear a taken one
const actions = computed(() => [
  ...(props.isAllowedToCheckIn && !props.seat.occupant ? ['sitHere'] : []),
  ...(props.isAllowedToCheckIn && isOwn.value ? ['leave'] : []),
  ...(props.isAllowedToAssign && !props.seat.occupant ? ['assign'] : []),
  ...(props.isAllowedToAssign && props.seat.occupant ? ['clear'] : []),
])

// Clearing takes someone off their seat with no way back, so it asks again with their name first.
const isConfirmingClear = ref(false)
const cancelClear = ref<ComponentPublicInstance | null>(null)
// The clear button gives way to the question, so the focus moves to its safe answer instead of falling to the page.
const askToClear = async () => {
  isConfirmingClear.value = true
  await nextTick()
  const element: unknown = cancelClear.value?.$el
  if (element instanceof HTMLElement) {
    element.focus()
  }
}
// The question names the occupant shown, so it ends once they leave or someone else sits down in a live update.
watch(
  () => props.seat.occupant?.id,
  () => {
    isConfirmingClear.value = false
  },
)

const userId = ref<number | null>(null)
const $i18n = useI18n()
// The desk knows people by the name they go by, so that leads, with the username and the seat someone holds below:
// assigning a seated person moves them.
const userOptions = computed(() =>
  props.users.map((user) => ({
    title: user.nickname ?? user.username,
    subtitle: [
      ...(user.nickname ? [user.username] : []),
      ...(user.seatLabel
        ? [$i18n.t('pages.seating.seat', { label: user.seatLabel })]
        : []),
    ].join(' · '),
    value: user.id,
    terms: [user.username, user.nickname ?? ''],
  })),
)
// Vuetify would match the title only, which hides the username behind a nickname
const matchesUser = (
  _value: string,
  query: string,
  item?: { raw: { terms: string[] } },
): boolean => {
  const needle = query.trim().toLowerCase()
  return (
    item?.raw.terms.some((term) => term.toLowerCase().includes(needle)) ?? false
  )
}
const pickedUser = computed(() => {
  const user = props.users.find(({ id }) => id === userId.value)
  return user
    ? { name: user.nickname ?? user.username, seatLabel: user.seatLabel }
    : undefined
})
// another seat starts with an empty picker and no open question
watch(
  () => props.seat.key,
  () => {
    userId.value = null
    isConfirmingClear.value = false
  },
)

// names the occupant shown, so the server clears only them and not someone who sat down since
const onClear = () => {
  if (props.seat.occupant) {
    $emit('clear', seatId.value, props.seat.occupant.id)
  }
}

const onAssign = () => {
  if (userId.value !== null) {
    $emit('assign', seatId.value, userId.value)
  }
}
</script>

<style lang="scss" scoped>
.seat-popover {
  min-width: 240px;
  max-width: 320px;
}

.seat-popover__requests {
  padding: 0;
  list-style: none;
}

.seat-popover__request + .seat-popover__request {
  margin-top: 8px;
}

.seat-popover__request-text {
  overflow-wrap: anywhere;
}
</style>
