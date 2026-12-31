<template>
  <VAutocomplete
    v-model="seatKey"
    :items="options"
    item-props
    :custom-filter="matches"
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
import { occupantName, type DraftSeat } from '~/utils/seating/draft'

interface Props {
  seats: DraftSeat[]
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  select: [seatKey: string]
}>()

const $i18n = useI18n()

interface Option {
  title: string
  subtitle?: string
  value: string
  // what a query is matched against: the label, and the username and nickname of whoever sits there
  terms: string[]
}

const compare = (first: string, second: string) =>
  first.localeCompare(second, undefined, {
    numeric: true,
    sensitivity: 'base',
  })

// The seated people by the name they go by, then the free seats by label, each leading to its seat
const options = computed(() => {
  const people: Option[] = []
  const free: Option[] = []
  for (const seat of props.seats) {
    if (seat.occupant) {
      people.push({
        title: occupantName(seat.occupant),
        subtitle: $i18n.t('pages.seating.seat', { label: seat.label }),
        value: seat.key,
        terms: [
          seat.label,
          seat.occupant.username,
          seat.occupant.nickname ?? '',
        ],
      })
    } else {
      free.push({
        title: $i18n.t('pages.seating.free', { label: seat.label }),
        value: seat.key,
        terms: [seat.label],
      })
    }
  }
  people.sort((first, second) => compare(first.title, second.title))
  free.sort((first, second) => compare(first.terms[0], second.terms[0]))
  return [...people, ...free]
})

// Vuetify would match the title only, which names neither the username behind a nickname nor a taken seat's label
const matches = (
  _value: string,
  query: string,
  item?: { raw: Option },
): boolean => {
  const needle = query.trim().toLowerCase()
  return (
    item?.raw.terms.some((term) => term.toLowerCase().includes(needle)) ?? false
  )
}

const seatKey = ref<string | null>(null)
watch(seatKey, (key) => {
  if (key !== null) {
    $emit('select', key)
  }
})
</script>
