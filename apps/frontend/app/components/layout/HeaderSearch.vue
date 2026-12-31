<template>
  <div ref="root" class="header-search" data-testid="header-search">
    <!-- Both render on the server and CSS picks one by the width: Vuetify's display knows no width there and keeps
         it 0 through the hydration, so choosing by xs would show the icon first and swap in the field after it -->
    <VBtn
      v-if="!isExpanded"
      icon
      class="header-search-open"
      :aria-label="$t('layout.search.open')"
      data-testid="header-search-open"
      @click="expand"
    >
      <VIcon :icon="mdiMagnify" />
    </VBtn>
    <VTextField
      ref="field"
      v-model="text"
      type="search"
      density="compact"
      variant="solo-filled"
      flat
      hide-details
      single-line
      clearable
      autocomplete="off"
      :prepend-inner-icon="mdiMagnify"
      :placeholder="$t('layout.search.placeholder')"
      :aria-label="$t('layout.search.label')"
      :loading="isLoading"
      aria-autocomplete="list"
      :aria-expanded="isListShown"
      :aria-controls="listId"
      :aria-activedescendant="activeHit ? optionId(activeHit) : undefined"
      class="header-search-field"
      :class="{ 'header-search-field--collapsible': !isExpanded }"
      @focus="isOpen = true"
      @keydown="onKeydown"
      @blur="onBlur"
    >
      <VMenu
        :model-value="isListShown"
        target="parent"
        :close-on-content-click="false"
        :retain-focus="false"
        :persistent="true"
        :no-click-animation="true"
        :scrim="false"
        location="bottom"
        min-width="100%"
        max-height="70vh"
      >
        <div
          v-if="groups.length === 0"
          role="status"
          class="header-search-empty px-4 py-3"
        >
          {{ $t('layout.search.nothingFound') }}
        </div>
        <VList
          v-else
          :id="listId"
          role="listbox"
          density="compact"
          :aria-label="$t('layout.search.label')"
          data-testid="header-search-list"
        >
          <div
            v-for="group in groups"
            :key="group.kind"
            role="group"
            :aria-labelledby="`${listId}-${group.kind}`"
          >
            <VListSubheader :id="`${listId}-${group.kind}`">
              {{ $t(`layout.search.kinds.${group.kind}`) }}
            </VListSubheader>
            <VListItem
              v-for="hit in group.hits"
              :id="optionId(hit)"
              :key="`${hit.kind}-${hit.id}`"
              role="option"
              :aria-selected="hit === activeHit"
              :active="hit === activeHit"
              :title="hit.title"
              :subtitle="hit.excerpt ?? undefined"
              @mousedown.prevent
              @click="open(hit)"
            />
          </div>
        </VList>
      </VMenu>
    </VTextField>
  </div>
</template>

<script lang="ts" setup>
import { mdiMagnify } from '@mdi/js'
import { useId } from 'vue'
import { useDisplay } from 'vuetify'
import type { SearchHit } from '@repo/shared/src/api/search/search.schema'
import useGlobalSearch from '~/composables/useGlobalSearch'

const { text, groups, isLoading } = useGlobalSearch()
const { xs } = useDisplay()

const listId = `header-search-${useId()}`
const optionId = (hit: SearchHit) => `${listId}-${hit.kind}-${hit.id}`
const root = ref<HTMLElement | null>(null)
const field = ref<{ focus: () => void } | null>(null)
const isOpen = ref(false)
const activeIndex = ref(-1)
// on a phone the field starts as an icon, since the bar is full
const isExpanded = ref(false)
const isTextLongEnough = computed(() => (text.value ?? '').trim().length >= 2)
// "nothing found" only after an answer, not while the first request is on its way
const hasAnswer = ref(false)
const isListShown = computed(
  () =>
    isOpen.value &&
    isTextLongEnough.value &&
    (groups.value.length > 0 || (hasAnswer.value && !isLoading.value)),
)
const hits = computed(() => groups.value.flatMap((group) => group.hits))
// -1 while no hit is active, which an index misses, where at() would pick the last hit
const activeHit = computed(() =>
  activeIndex.value < 0 ? undefined : hits.value.at(activeIndex.value),
)

// VTextField puts a `role` prop on its field wrapper as well as on the input, which would announce two comboboxes, so
// the role goes onto the input alone.
const setInputRole = () => {
  root.value?.querySelector('input')?.setAttribute('role', 'combobox')
}
onMounted(setInputRole)

const expand = async () => {
  isExpanded.value = true
  await nextTick()
  setInputRole()
  field.value?.focus()
}

watch(text, () => {
  // a new text starts a new list
  activeIndex.value = -1
  isOpen.value = true
  hasAnswer.value = false
})
watch(isLoading, (value, before) => {
  if (before && !value) {
    hasAnswer.value = true
  }
})
watch(groups, () => {
  activeIndex.value = -1
})

const close = () => {
  isOpen.value = false
  activeIndex.value = -1
}

const open = (hit: SearchHit) => {
  // The text stays on purpose, so a later focus shows the list again and the user can pick another hit.
  close()
  void navigateTo(hit.path)
}

const move = (step: number) => {
  isOpen.value = true
  const count = hits.value.length
  if (count === 0) {
    return
  }
  activeIndex.value = (activeIndex.value + step + count) % count
}

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    move(1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    move(-1)
  } else if (event.key === 'Enter' && activeHit.value) {
    event.preventDefault()
    open(activeHit.value)
  } else if (event.key === 'Escape') {
    close()
  }
}

const onBlur = () => {
  close()
  if (xs.value && !isTextLongEnough.value) {
    isExpanded.value = false
  }
}
</script>

<style scoped lang="scss">
.header-search-field {
  // the wrapper is a flex item of the app bar without a width of its own, so a percentage would let the field
  // shrink to its smallest size; the viewport keeps it from crowding out the clock and the buttons on a small screen
  width: min(22rem, 30vw);
}

// the icon above xs, the field on xs until the icon expands it
.header-search-open {
  display: none;
}

@media (max-width: 599.98px) {
  .header-search-field {
    width: 12rem;
  }

  .header-search-open {
    display: inline-grid;
  }

  .header-search-field--collapsible {
    display: none;
  }
}
</style>
