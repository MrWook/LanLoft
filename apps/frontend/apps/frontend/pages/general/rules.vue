<template>
  <VRow class="template-list">
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="rules"
        :allowed="$rules.isAllowedToAdd.value"
        @add="openAdd"
      />
    </VCol>
    <VCol v-for="row in data" :key="row.id" cols="12" class="entry-row">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <VRow class="align-center entry">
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
      v-if="$rules.isAllowedToAdd || $rules.isAllowedToUpdate"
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
import { type ListRulesEntry } from '@repo/shared/src/api/general/rules/listRules.schema'
import useRules from '~/composables/pages/general/useRules'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogRule from '~/components/dialogs/pages/DialogRule.vue'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import pollInterval from '~/utils/pollInterval'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.general.rules'),
})
const $rules = useRules()
const { data, refresh } = await useAsyncData('rules-list', async () => {
  return await $rules.apiList()
})
const poll = useTimeoutPoll(refresh, pollInterval)
poll.resume()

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
        color: rgb(var(--v-theme-primary));
      }
    }

    &:nth-child(odd) {
      .entry {
        color: rgb(var(--v-theme-secondary));
      }
    }
  }
}
</style>
