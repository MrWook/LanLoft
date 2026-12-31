<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="games"
        :allowed="$gameInformation.isAllowedToCreate.value"
        :disable-cta="isPreview"
        :show-more-link="showMoreLink"
        @add="openAdd"
      />
    </VCol>
    <VCol v-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="refresh" />
    </VCol>
    <VCol v-else-if="dataFiltered.length" cols="12">
      <LayoutWidgetList :items="dataFiltered" item-key="slug">
        <template #default="{ item: row }">
          <div class="d-flex align-center game-row">
            <!-- the box art of the playing page, the name next to it describes it -->
            <div class="game-cover mr-4">
              <ImageWithFallback
                v-if="row.etiId"
                :src="getGameImage($config.public.imageUrl, row.etiId)"
                alt=""
                cover
                width="56"
                height="40"
                data-testid="game-cover"
              />
              <VIcon
                v-else
                :icon="mdiGamepadVariantOutline"
                class="text-medium-emphasis"
              />
            </div>
            <!-- a link, so the keyboard reaches it, its click area covers the whole row -->
            <NuxtLink
              :to="`/gaming/gameInformation/${row.slug}`"
              class="flex-grow-1 game-link"
              data-testid="game-link"
            >
              {{ row.name }}
            </NuxtLink>
            <GameFollowToggle
              v-if="!isPreview"
              :eti-id="row.etiId"
              class="game-action"
            />
            <ButtonEdit
              v-if="$gameInformation.isAllowedToUpdate.value && !isPreview"
              :label="row.name"
              class="mx-2 game-action"
              @click="openEdit(row)"
            />
            <ButtonDelete
              v-if="$gameInformation.isAllowedToDelete.value && !isPreview"
              :label="row.name"
              class="mx-2 game-action"
              @click="onDelete(row)"
            />
            <!-- shows that the row opens the details of the game -->
            <VIcon :icon="mdiChevronRight" class="ml-2 text-medium-emphasis" />
          </div>
        </template>
      </LayoutWidgetList>
    </VCol>
    <VCol v-else cols="12">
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
      :data="editData"
      @save="refresh"
      @edit="refresh"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.name"
      @confirm="onConfirmRemove"
    />
  </VRow>
</template>

<script lang="ts" setup>
import { mdiChevronRight, mdiGamepadVariantOutline } from '@mdi/js'
import { defineAsyncComponent } from 'vue'
import useGameInformation from '~/composables/pages/gaming/useGameInformation'
import useSettings from '~/composables/useSettings'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import LayoutWidgetList from '~/components/layout/Widget/LayoutWidgetList.vue'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import GameFollowToggle from '~/components/pages/gaming/gameInformation/GameFollowToggle.vue'
import useGameFollows from '~/composables/useGameFollows'
import ImageWithFallback from '~/components/common/ImageWithFallback.vue'
import getGameImage from '~/utils/getGameImage'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import type { ListGameInformationPayloadEntrySchema } from '@repo/shared/src/api/gaming/gameInformation/listGameInformation.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import LoadFailed from '~/components/common/LoadFailed.vue'

// Only rendered for admins, async so that its form fields stay out of the bundle of everyone else
const DialogGame = defineAsyncComponent(
  () => import('~/components/dialogs/pages/DialogGame.vue'),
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

const $gameInformation = useGameInformation()
const $config = useRuntimeConfig()
const { settings } = useSettings()

const { data, refresh } = await useAsyncData(
  'game-informaton-list',
  async () => {
    return await $gameInformation.apiList(settings.value.config.language)
  },
)
// a failed reload keeps the games shown
const games = useLastLoaded(data, [])
const isLoadFailed = useLoadFailed(data)
useLiveUpdates(LiveUpdateTopic.GAME_INFORMATION, refresh)

// The toggles of the rows share this one read of the followed games and of the games they follow.
const $gameFollows = useGameFollows()
onMounted(() => {
  Promise.all([$gameFollows.load(), $gameFollows.loadCatalog()]).catch(
    (error: unknown) => {
      console.error(error)
    },
  )
})

const dataFiltered = computed(() => {
  if (props.maxEntries) {
    return games.value.slice(0, props.maxEntries)
  }
  return games.value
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
</script>

<style lang="scss" scoped>
.game-cover {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 40px;
  overflow: hidden;
  border-radius: 4px;
  background: rgba(var(--v-theme-on-surface), 0.08);
}

.game-row {
  position: relative;
  border-radius: 4px;
  transition: opacity 0.2s ease;

  &:hover {
    opacity: 0.7;
  }

  // the focus ring goes around the whole row, which the link covers
  &:has(.game-link:focus-visible) {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 4px;
  }
}

.game-link {
  color: inherit;
  text-decoration: none;

  &:focus-visible {
    outline: none;
  }

  // stretches the click area over the row
  &::after {
    content: '';
    position: absolute;
    inset: 0;
  }
}

// above the stretched link, so they get their own clicks
.game-action {
  position: relative;
  z-index: 1;
}
</style>
