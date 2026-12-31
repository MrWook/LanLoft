<template>
  <VRow class="template-list">
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="rules"
        :allowed="$rules.isAllowedToAdd.value"
        :disable-cta="disableCta"
        :show-more-link="showMoreLink"
        @add="openAdd"
      />
    </VCol>
    <VCol v-for="row in dataFiltered" :key="row.id" cols="12" class="entry-row">
      <LayoutWidget :enable-header="false" class="entry">
        <template #widget-content>
          <VRow class="align-center">
            <VCol cols="10">{{ row.text }}</VCol>
            <VCol
              v-if="$rules.isAllowedToDelete.value"
              cols="1"
              class="pl-0 pr-0 text-center"
            >
              <ButtonDelete @click.stop="onDelete(row)" />
            </VCol>
            <VCol
              v-if="$rules.isAllowedToUpdate.value"
              cols="1"
              class="pl-0 pr-0 text-center"
            >
              <ButtonEdit @click.stop="openEdit(row)" />
            </VCol>
          </VRow>
        </template>
      </LayoutWidget>
    </VCol>
    <DialogRule
      v-if="$rules.isAllowedToAdd.value || $rules.isAllowedToUpdate.value"
      v-model="isDialogEditAddOpen"
      :data="editData!"
      @save="refresh"
      @edit="refresh"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      @confirm="onConfirmRemove"
    />
  </VRow>
</template>

<script lang="ts" setup>
import { defineAsyncComponent } from 'vue'
import { type ListRulesEntry } from '@repo/shared/src/api/general/rules/listRules.schema'
import useRules from '~/composables/pages/general/useRules'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import pollInterval from '~/utils/pollInterval'

// Only rendered for admins, async so that its form fields stay out of the bundle of everyone else
const DialogRule = defineAsyncComponent(
  () => import('~/components/dialogs/pages/DialogRule.vue'),
)

interface Props {
  maxEntries?: number
  showMoreLink?: string
  disableCta?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  maxEntries: undefined,
  showMoreLink: '',
  disableCta: false,
})

const $rules = useRules()
// Keep last successful data so that UI doesn't clear on transient network/server errors
const lastSuccessful = ref<ListRulesEntry[] | null>(null)
const { data, refresh } = await useAsyncData('rules-list', async () => {
  try {
    const result = await $rules.apiList()
    // cache last successful response
    lastSuccessful.value = result
    return result
  } catch {
    // on error, keep showing the last known good data
    return lastSuccessful.value ?? []
  }
})
useTimeoutPoll(refresh, pollInterval)

const dataFiltered = computed(() => {
  if (data.value && props.maxEntries) {
    return data.value?.slice(0, props.maxEntries)
  }
  return data.value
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
.template-list {
  .entry-row {
    &:nth-child(even) {
      .entry {
        background-color: rgba(var(--v-theme-primary), 0.1);
      }
    }

    &:nth-child(odd) {
      .entry {
        background-color: rgba(var(--v-theme-secondary), 0.1);
      }
    }
  }
}
</style>
