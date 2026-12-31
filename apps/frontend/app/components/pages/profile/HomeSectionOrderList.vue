<template>
  <ul ref="list" class="home-section-list">
    <li
      v-if="isTogglable"
      class="home-section-list__row"
      data-testid="home-section-announcements"
    >
      <VIcon :icon="mdiLock" size="small" />
      <span class="home-section-list__name">
        {{ $t('pages.home.sections.announcements') }}
      </span>
      <span class="text-body-2">{{ $t('pages.home.layout.fixed') }}</span>
    </li>
    <li
      v-for="(section, index) in sections"
      :key="section"
      class="home-section-list__row home-section-list__row--movable"
      :data-testid="`home-section-${section}`"
    >
      <!-- The arrows move a row for the keyboard and a screen reader, so the handle is for the pointer only. -->
      <VIcon
        :icon="mdiDragVertical"
        class="home-section-list__handle"
        :class="{ 'home-section-list__handle--disabled': isDisabled }"
        aria-hidden="true"
        :data-testid="`home-section-${section}-handle`"
      />
      <VSwitch
        v-if="isTogglable"
        :model-value="!hidden.includes(section)"
        :label="$t(`pages.home.sections.${section}`)"
        color="primary"
        density="compact"
        hide-details
        :disabled="isDisabled"
        class="home-section-list__name"
        :data-testid="`home-section-${section}-toggle`"
        @update:model-value="emit('toggle', section, Boolean($event))"
      />
      <span v-else class="home-section-list__name">
        {{ $t(`pages.home.sections.${section}`) }}
      </span>
      <VBtn
        :icon="mdiArrowUp"
        :aria-label="
          $t('pages.home.layout.up', {
            section: $t(`pages.home.sections.${section}`),
          })
        "
        :disabled="isDisabled || index === 0"
        size="small"
        variant="text"
        :data-testid="`home-section-${section}-up`"
        @click="emit('move', section, -1)"
      />
      <VBtn
        :icon="mdiArrowDown"
        :aria-label="
          $t('pages.home.layout.down', {
            section: $t(`pages.home.sections.${section}`),
          })
        "
        :disabled="isDisabled || index === sections.length - 1"
        size="small"
        variant="text"
        :data-testid="`home-section-${section}-down`"
        @click="emit('move', section, 1)"
      />
    </li>
    <li
      v-if="isTogglable"
      class="home-section-list__row"
      data-testid="home-section-sponsors"
    >
      <VIcon :icon="mdiLock" size="small" />
      <span class="home-section-list__name">
        {{ $t('pages.home.sections.sponsors') }}
      </span>
      <span class="text-body-2">{{ $t('pages.home.layout.fixed') }}</span>
    </li>
  </ul>
</template>

<script lang="ts" setup>
import { mdiArrowDown, mdiArrowUp, mdiDragVertical, mdiLock } from '@mdi/js'
import type { HomeSection } from '@repo/shared/src/api/admin/settings/settingsTypes'

import type Sortable from 'sortablejs'
import type { SortableEvent } from 'sortablejs'

const {
  sections,
  hidden = [],
  isDisabled,
} = defineProps<{
  sections: readonly HomeSection[]
  hidden?: readonly HomeSection[]
  // Without it the list only orders, e.g. where the sections can't be hidden.
  isTogglable: boolean
  // While a save is in flight or the viewer may not edit.
  isDisabled?: boolean
}>()

const emit = defineEmits<{
  move: [section: HomeSection, direction: -1 | 1]
  toggle: [section: HomeSection, isShown: boolean]
  reorder: [sections: HomeSection[]]
}>()

const list = useTemplateRef<HTMLElement>('list')
let sortable: Sortable | undefined

// Vue owns the rows, so the row Sortable moved goes back to where it was, and the new order arrives through the props.
const onUpdate = (event: SortableEvent) => {
  const { item, from, oldIndex, oldDraggableIndex, newDraggableIndex } = event
  if (
    oldIndex === undefined ||
    oldDraggableIndex === undefined ||
    newDraggableIndex === undefined
  ) {
    return
  }
  from.removeChild(item)
  from.insertBefore(item, from.children.item(oldIndex))
  const next = [...sections]
  next.splice(newDraggableIndex, 0, ...next.splice(oldDraggableIndex, 1))
  emit('reorder', next)
}

// Sortable reads the window while it loads, so it is imported in the browser only.
onMounted(async () => {
  const { default: SortableJs } = await import('sortablejs')
  if (!list.value) {
    return
  }
  sortable = SortableJs.create(list.value, {
    // The locked rows sit in the same list and neither move nor count for the indexes.
    draggable: '.home-section-list__row--movable',
    handle: '.home-section-list__handle',
    animation: 150,
    disabled: isDisabled,
    onUpdate,
  })
})

watch(
  () => isDisabled,
  (value) => sortable?.option('disabled', value),
)

onBeforeUnmount(() => {
  sortable?.destroy()
  sortable = undefined
})
</script>

<style lang="scss" scoped>
.home-section-list {
  display: flex;
  flex-direction: column;
  padding: 0;
  margin: 0;
  list-style: none;
}

.home-section-list__row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
}

.home-section-list__name {
  flex: 1;
}

.home-section-list__handle {
  cursor: grab;
  touch-action: none;
  opacity: 0.6;
}

.home-section-list__handle--disabled {
  cursor: default;
  opacity: 0.3;
}
</style>
