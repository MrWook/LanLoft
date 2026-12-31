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
            <!-- numbered, so that a rule can be referred to, e.g. "rule 6"; the orga keeps the numbers stable with the order -->
            <span class="rule-number text-medium-emphasis">
              {{ index + 1 }}.
            </span>
            <span class="flex-grow-1">{{ row.text }}</span>
            <template v-if="$rules.isAllowedToUpdate.value && !isPreview">
              <VBtn
                :icon="mdiArrowUp"
                :aria-label="$t('pages.rules.moveUp')"
                :disabled="isMoving || index === 0"
                data-testid="rule-move-up"
                density="compact"
                variant="plain"
                @click.stop="onMove(row, -1)"
              />
              <VBtn
                :icon="mdiArrowDown"
                :aria-label="$t('pages.rules.moveDown')"
                :disabled="isMoving || index === rules.length - 1"
                data-testid="rule-move-down"
                density="compact"
                variant="plain"
                @click.stop="onMove(row, 1)"
              />
            </template>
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
    <VCol v-else-if="data" cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <p class="text-medium-emphasis" data-testid="rules-empty">
            {{ $t('pages.rules.noRules') }}
          </p>
        </template>
      </LayoutWidget>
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
import { mdiArrowDown, mdiArrowUp } from '@mdi/js'
import type { ListRulesEntry } from '@repo/shared/src/api/general/rules/listRules.schema'
import useRules from '~/composables/pages/general/useRules'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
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

// Moving sends every rule of the language in the new order. The buttons wait for the answer, so a second click can't
// send a list that was made from the old order.
const isMoving = ref(false)
const onMove = async (rule: ListRulesEntry, step: -1 | 1) => {
  const ids = rules.value.map(({ id }) => id)
  const from = ids.indexOf(rule.id)
  const to = from + step
  const other = ids.at(to)
  if (from === -1 || to < 0 || other === undefined) {
    return
  }
  ids[to] = rule.id
  ids[from] = other
  isMoving.value = true
  try {
    const success = await $rules.apiOrder(ids)
    if (success) {
      await refresh()
    }
  } finally {
    isMoving.value = false
  }
}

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
