<template>
  <VAutocomplete
    v-model="seatKey"
    :items="options"
    :label="$t('pages.seating.search')"
    :prepend-inner-icon="mdiMagnify"
    :no-data-text="$t('pages.seating.searchEmpty')"
    density="comfortable"
    variant="solo-filled"
    flat
    clearable
    hide-details
    auto-select-first
    data-testid="seating-search"
  />
</template>

<script lang="ts" setup>
import { mdiMagnify } from '@mdi/js'
import type { DraftSeat } from '~/utils/seating/draft'

interface Props {
  seats: DraftSeat[]
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  select: [seatKey: string]
}>()

// the seated people by name, each leading to their seat
const options = computed(() =>
  props.seats
    .flatMap((seat) =>
      seat.occupant ? [{ title: seat.occupant.username, value: seat.key }] : [],
    )
    .sort((first, second) => first.title.localeCompare(second.title)),
)

const seatKey = ref<string | null>(null)
watch(seatKey, (key) => {
  if (key !== null) {
    $emit('select', key)
  }
})
</script>
