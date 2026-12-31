<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="rules"
        :allowed="$rules.isAllowedToAdd.value"
        :disable-cta="isPreview"
        :show-more-link="showMoreLink"
        @add="openAdd"
      />
    </VCol>
    <VCol v-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="refresh" />
    </VCol>
    <VCol v-else-if="dataFiltered.length" cols="12">
      <LayoutWidgetList :items="dataFiltered" item-key="id">
        <template #default="{ item: row, index }">
          <div
            :data-highlight-id="row.id"
            :class="{ 'is-highlighted': highlightedId === String(row.id) }"
            class="d-flex align-center"
          >
            <!-- numbered, so that a rule can be referred to, e.g. "rule 6" -->
            <span class="rule-number text-medium-emphasis">
              {{ index + 1 }}.
            </span>
            <span class="flex-grow-1">{{ row.text }}</span>
            <ButtonEdit
              v-if="$rules.isAllowedToUpdate.value && !isPreview"
              :label="row.text"
              class="mx-2"
              @click.stop="openEdit(row)"
            />
            <ButtonDelete
              v-if="$rules.isAllowedToDelete.value && !isPreview"
              :label="row.text"
              class="mx-2"
              @click.stop="onDelete(row)"
            />
          </div>
        </template>
      </LayoutWidgetList>
    </VCol>
    <DialogRule
      v-if="$rules.isAllowedToAdd.value || $rules.isAllowedToUpdate.value"
      v-model="isDialogEditAddOpen"
      :data="editData"
      @save="refresh"
      @edit="refresh"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.text"
      @confirm="onConfirmRemove"
    />
  </VRow>
</template>

<script lang="ts" setup>
import { defineAsyncComponent } from 'vue'
import type { ListRulesEntry } from '@repo/shared/src/api/general/rules/listRules.schema'
import useRules from '~/composables/pages/general/useRules'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import LayoutWidgetList from '~/components/layout/Widget/LayoutWidgetList.vue'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useHighlight from '~/composables/utils/useHighlight'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import LoadFailed from '~/components/common/LoadFailed.vue'

// Only rendered for admins, async so that its form fields stay out of the bundle of everyone else
const DialogRule = defineAsyncComponent(
  () => import('~/components/dialogs/pages/DialogRule.vue'),
)

interface Props {
  maxEntries?: number
  showMoreLink?: string
  // shown on the home page, without the add, edit and delete buttons
  isPreview?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  maxEntries: undefined,
  showMoreLink: '',
  isPreview: false,
})

const $rules = useRules()
const { data, refresh } = await useAsyncData('rules-list', async () => {
  return await $rules.apiList()
})
// a failed reload keeps the rules shown
const rules = useLastLoaded(data, [])
const isLoadFailed = useLoadFailed(data)
useLiveUpdates(LiveUpdateTopic.RULES, refresh)
// the preview on the home page has no use for a link to one rule
const { highlightedId } = useHighlight(
  computed(() => !props.isPreview && Boolean(data.value)),
)

const dataFiltered = computed(() => {
  if (props.maxEntries) {
    return rules.value.slice(0, props.maxEntries)
  }
  return rules.value
})

const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<ListRulesEntry>()

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<ListRulesEntry>()
const onConfirmRemove = async (event: ListRulesEntry) => {
  const success = await $rules.apiDelete(event.id)
  if (success) {
    await refresh()
  }
}
</script>

<style lang="scss" scoped>
.rule-number {
  flex: 0 0 auto;
  min-width: 2.5em;
  font-variant-numeric: tabular-nums;
}
</style>
