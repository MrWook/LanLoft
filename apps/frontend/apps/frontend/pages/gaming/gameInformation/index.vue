<template>
  <VRow class="template-list">
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="games"
        :allowed="$gameInformation.isAllowedToCreate.value"
        @add="openAdd"
      />
    </VCol>
    <VCol v-for="row in data" :key="row.slug" cols="12" class="entry-row">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <VRow class="align-center entry">
            <VCol cols="10" class="clickable" @click="navigateToGame(row.slug)">
              {{ row.name }}
            </VCol>
            <VCol
              v-if="$gameInformation.isAllowedToDelete.value"
              cols="1"
              class="pl-0 pr-0 text-center"
            >
              <ButtonDelete @click.stop="onDelete(row)" />
            </VCol>
            <VCol
              v-if="$gameInformation.isAllowedToUpdate.value"
              cols="1"
              class="pl-0 pr-0 text-center"
            >
              <ButtonEdit @click.stop="openEdit(row)" />
            </VCol>
          </VRow>
        </template>
      </LayoutWidget>
    </VCol>
    <VCol v-if="!data || data.length === 0" cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <VRow class="align-center">
            <VCol cols="12" class="text-center">
              {{ $t('pages.gaming.games.noGames') }}
            </VCol>
          </VRow>
        </template>
      </LayoutWidget>
    </VCol>
    <DialogGame
      v-if="
        $gameInformation.isAllowedToCreate || $gameInformation.isAllowedToUpdate
      "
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
import useGameInformation from '~/composables/pages/gaming/useGameInformation'
import useSettings from '~/composables/useSettings'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogGame from '~/components/dialogs/pages/DialogGame.vue'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import { type ListGameInformationPayloadSchema } from '@repo/shared/src/api/gaming/gameInformation/listGameInformation.schema'
import pollInterval from '~/utils/pollInterval'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.gaming.games'),
})

const $gameInformation = useGameInformation()
const { settings } = useSettings()

const { data, refresh } = await useAsyncData('games-list', async () => {
  return await $gameInformation.apiList(settings.value.config.language)
})
const poll = useTimeoutPoll(refresh, pollInterval)
poll.resume()

const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<ListGameInformationPayloadSchema>()

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<ListGameInformationPayloadSchema>()

const onConfirmRemove = async (event: ListGameInformationPayloadSchema) => {
  const success = await $gameInformation.apiDelete(event.slug)
  if (success) {
    await refresh()
  }
}

const navigateToGame = (slug: string) => {
  // eslint-disable-next-line @typescript-eslint/no-floating-promises
  navigateTo(`/gaming/gameInformation/${slug}`)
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

.clickable {
  cursor: pointer;
  transition: opacity 0.2s ease;

  &:hover {
    opacity: 0.7;
  }
}
</style>
