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
        </p>
      </template>

      <VAutocomplete
        v-if="isAllowedToAssign && !seat.occupant"
        v-model="userId"
        class="mt-3"
        :items="userOptions"
        :label="$t('pages.seating.attendee')"
        density="compact"
        hide-details
        auto-select-first
      />
    </VCardText>
    <VCardActions v-if="actions.length">
      <VSpacer />
      <VBtn
        v-if="actions.includes('sitHere')"
        color="primary"
        variant="flat"
        @click="$emit('checkIn', seatId)"
      >
        {{ $t('pages.seating.sitHere') }}
      </VBtn>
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
      <VBtn v-if="actions.includes('clear')" color="error" @click="onClear">
        {{ $t('pages.seating.clear') }}
      </VBtn>
    </VCardActions>
  </VCard>
</template>

<script lang="ts" setup>
import { occupantName, type DraftSeat } from '~/utils/seating/draft'

interface Props {
  seat: DraftSeat
  ownUserId: number | null
  isAllowedToCheckIn: boolean
  isAllowedToAssign: boolean
  // the attendees the desk can seat, in the order to offer them
  users: { id: number; username: string }[]
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  checkIn: [seatId: number]
  leave: []
  assign: [seatId: number, userId: number]
  clear: [seatId: number, occupantUserId: number]
}>()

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

const userId = ref<number | null>(null)
const userOptions = computed(() =>
  props.users.map(({ id, username }) => ({ title: username, value: id })),
)
// another seat starts with an empty picker
watch(
  () => props.seat.key,
  () => {
    userId.value = null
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
</style>
