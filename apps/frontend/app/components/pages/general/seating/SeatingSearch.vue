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
  clear: []
}>()

const $i18n = useI18n()

interface Option {
  title: string
  subtitle?: string
  value: string
  // what a query is matched against: the label, and the username and nickname of whoever sits there
  terms: string[]
  onClick: () => void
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
        onClick: () => {
          onPick(seat.key)
        },
      })
    } else {
      free.push({
        title: $i18n.t('pages.seating.free', { label: seat.label }),
        value: seat.key,
        terms: [seat.label],
        onClick: () => {
          onPick(seat.key)
        },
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
// A new pick leads to its seat, and clearing the field drops the highlight the pick left on the plan.
watch(seatKey, (key) => {
  if (key === null) {
    $emit('clear')
  } else {
    $emit('select', key)
  }
})
// Vuetify keeps the model when the same entry is picked again, so the watch stays silent. The click runs before
// Vuetify's own handler, so a seat key that is still the model is that repeated pick, which brings the seat back
// into view after the plan was moved.
const onPick = (key: string) => {
  if (key === seatKey.value) {
    $emit('select', key)
  }
}
</script>
