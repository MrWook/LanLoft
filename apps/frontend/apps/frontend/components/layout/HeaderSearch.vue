<template>
  <div class="header-search" data-testid="header-search">
    <VBtn
      v-if="isCollapsed"
      icon
      :aria-label="$t('layout.search.open')"
      data-testid="header-search-open"
      @click="expand"
    >
      <VIcon :icon="mdiMagnify" />
    </VBtn>
    <VTextField
      v-else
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
      class="header-search-field"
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
        <VList
          role="listbox"
          density="compact"
          :aria-label="$t('layout.search.label')"
          data-testid="header-search-list"
        >
          <VListItem
            v-if="groups.length === 0"
            :title="$t('layout.search.nothingFound')"
            disabled
          />
          <template v-for="group in groups" :key="group.kind">
            <VListSubheader>
              {{ $t(`layout.search.kinds.${group.kind}`) }}
            </VListSubheader>
            <VListItem
              v-for="hit in group.hits"
              :key="`${hit.kind}-${hit.id}`"
              role="option"
              :active="hit === activeHit"
              :title="hit.title"
              :subtitle="hit.excerpt ?? undefined"
              @mousedown.prevent
              @click="open(hit)"
            />
          </template>
        </VList>
      </VMenu>
    </VTextField>
  </div>
</template>

<script lang="ts" setup>
import { mdiMagnify } from '@mdi/js'
import { useDisplay } from 'vuetify'
import type { SearchHit } from '@repo/shared/src/api/search/search.schema'
import useGlobalSearch from '~/composables/useGlobalSearch'

const { text, groups, isLoading } = useGlobalSearch()
const { xs } = useDisplay()

const field = ref<{ focus: () => void } | null>(null)
const isOpen = ref(false)
const activeIndex = ref(-1)
// on a phone the field starts as an icon, since the bar is full
const isExpanded = ref(false)
const isCollapsed = computed(() => xs.value && !isExpanded.value)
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
const activeHit = computed(() => hits.value[activeIndex.value])

const expand = async () => {
  isExpanded.value = true
  await nextTick()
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

<style scoped>
.header-search-field {
  width: min(22rem, 100%);
}

@media (max-width: 599.98px) {
  .header-search-field {
    width: 12rem;
  }
}
</style>
