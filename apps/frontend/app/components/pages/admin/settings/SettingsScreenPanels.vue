<template>
  <section class="settings-screen-panels" data-testid="settings-screen-panels">
    <div class="d-flex align-center justify-space-between ga-2">
      <h3 class="text-subtitle-1">
        {{ $t('pages.settings.customPanels.header') }}
      </h3>
      <VBtn :prepend-icon="mdiPlus" variant="tonal" @click="onAdd">
        {{ $t('pages.settings.customPanels.add') }}
      </VBtn>
    </div>
    <p class="text-body-2 text-medium-emphasis mt-1">
      {{ $t('pages.settings.customPanels.intro') }}
    </p>
    <VList v-if="panels.length > 0" density="compact" class="mt-2">
      <VListItem
        v-for="panel in panels"
        :key="panel.id"
        data-testid="custom-panel"
      >
        <VListItemTitle :data-testid="`custom-panel-title-${panel.id}`">
          {{ panel.title }}
        </VListItemTitle>
        <VListItemSubtitle v-if="windowText(panel)">
          {{ windowText(panel) }}
        </VListItemSubtitle>
        <template #append>
          <div class="d-flex ga-1">
            <ButtonEdit :label="panel.title" @click.stop="onEdit(panel)" />
            <ButtonDelete :label="panel.title" @click.stop="onDelete(panel)" />
          </div>
        </template>
      </VListItem>
    </VList>
    <p v-else class="text-body-2 mt-2" data-testid="custom-panels-empty">
      {{ $t('pages.settings.customPanels.empty') }}
    </p>
    <DialogScreenPanel
      v-model="isDialogOpen"
      :data="dialogData"
      @saved="refresh"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.title"
      @confirm="onConfirmRemove"
    />
  </section>
</template>

<script lang="ts" setup>
import { mdiPlus } from '@mdi/js'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { ScreenPanelItem } from '@repo/shared/src/api/general/screen/screenPanels.schema'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogScreenPanel from '~/components/pages/admin/settings/DialogScreenPanel.vue'
import useScreenPanelsAdmin from '~/composables/pages/admin/useScreenPanelsAdmin'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'

const $emit = defineEmits<{
  // the list as loaded, so the panel picker names the panels by their title
  'update:panels': [panels: readonly ScreenPanelItem[]]
  // a deleted panel, which the picker of the unsaved form drops too
  'removed': [id: number]
}>()

const $i18n = useI18n()
const $panels = useScreenPanelsAdmin()

// Rendered only for an admin who may edit the panels, so the settings page asks for nothing more without that right.
// Not awaited, so the settings show while the list is on its way.
const { data: loaded, refresh } = useAsyncData(
  'settings-screen-panels',
  async () => {
    return await $panels.apiList()
  },
)
// a failed reload keeps the list shown
const panels = useLastLoaded(loaded, [])
useLiveUpdates(LiveUpdateTopic.SCREEN_PANELS, refresh)
watch(
  panels,
  (list) => {
    $emit('update:panels', list)
  },
  { immediate: true },
)

const windowText = (panel: ScreenPanelItem) => {
  const from =
    panel.showFrom === null
      ? null
      : $i18n.d(new Date(panel.showFrom), 'dateDayTime')
  const until =
    panel.showUntil === null
      ? null
      : $i18n.d(new Date(panel.showUntil), 'dateDayTime')
  if (from !== null && until !== null) {
    return $i18n.t('pages.settings.customPanels.window', { from, until })
  }
  if (from !== null) {
    return $i18n.t('pages.settings.customPanels.from', { from })
  }
  if (until !== null) {
    return $i18n.t('pages.settings.customPanels.until', { until })
  }
  return ''
}

const isDialogOpen = ref(false)
// null adds a panel
const dialogData = ref<ScreenPanelItem | null>(null)
const onAdd = () => {
  dialogData.value = null
  isDialogOpen.value = true
}
const onEdit = (panel: ScreenPanelItem) => {
  dialogData.value = panel
  isDialogOpen.value = true
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<ScreenPanelItem>()
const onConfirmRemove = async (panel: ScreenPanelItem) => {
  const isRemoved = await $panels.apiDelete(panel.id)
  if (!isRemoved) {
    return
  }
  $emit('removed', panel.id)
  await refresh()
}
</script>
