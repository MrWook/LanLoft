<template>
  <VRow class="template-list">
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="games"
        :allowed="$gameInformation.isAllowedToCreate.value"
        :disable-cta="disableCta"
        :show-more-link="showMoreLink"
        @add="openAdd"
      />
    </VCol>
    <VCol
      v-for="row in dataFiltered"
      :key="row.slug"
      cols="12"
      class="entry-row"
    >
      <LayoutWidget
        :enable-header="false"
        class="entry clickable"
        @click="navigateToGame(row.slug)"
      >
        <template #widget-content>
          <VRow class="align-center">
            <VCol cols="10">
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
        $gameInformation.isAllowedToCreate.value ||
        $gameInformation.isAllowedToUpdate.value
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
import { defineAsyncComponent } from 'vue'
import useGameInformation from '~/composables/pages/gaming/useGameInformation'
import useSettings from '~/composables/useSettings'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import { type ListGameInformationPayloadEntrySchema } from '@repo/shared/src/api/gaming/gameInformation/listGameInformation.schema'
import pollInterval from '~/utils/pollInterval'

// Only rendered for admins, async so that its form fields stay out of the bundle of everyone else
const DialogGame = defineAsyncComponent(
  () => import('~/components/dialogs/pages/DialogGame.vue'),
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

const $gameInformation = useGameInformation()
const { settings } = useSettings()

const { data, refresh } = await useAsyncData(
  'game-informaton-list',
  async () => {
    return await $gameInformation.apiList(settings.value.config.language)
  },
)
useTimeoutPoll(refresh, pollInterval)

const dataFiltered = computed(() => {
  if (data.value && props.maxEntries) {
    return data.value?.slice(0, props.maxEntries)
  }
  return data.value
})

const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<ListGameInformationPayloadEntrySchema>()

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<ListGameInformationPayloadEntrySchema>()

const onConfirmRemove = async (
  event: ListGameInformationPayloadEntrySchema,
) => {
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

.clickable {
  cursor: pointer;
  transition: opacity 0.2s ease;

  &:hover {
    opacity: 0.7;
  }
}
</style>
