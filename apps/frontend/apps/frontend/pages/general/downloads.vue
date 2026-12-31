<template>
  <div class="server-page">
    <VRow>
      <VCol cols="12">
        <LayoutWidgetPageHeader
          name="downloads"
          :allowed="$downloads.isAllowedToAdd.value"
          @add="openAdd"
        ></LayoutWidgetPageHeader>
      </VCol>

      <VCol v-if="downloads?.length" cols="12">
        <LayoutWidgetGrid>
          <LayoutWidget
            v-for="download in downloads"
            :key="download.id"
            :title="download.name"
            :enable-content-actions="true"
            class="download"
          >
            <!-- in the header, away from the download button, so it is not hit by mistake -->
            <template #widget-header-action>
              <ButtonDelete
                v-if="$downloads.isAllowedToDelete.value"
                @click.stop="onDelete(download)"
              />
            </template>
            <template #widget-content>
              <a
                :href="fileUrl(download)"
                :download="download.filename"
                :aria-label="
                  $t('pages.downloads.downloadName', { name: download.name })
                "
                class="download-image-link"
                data-testid="download-image-link"
                target="_blank"
              >
                <!-- the link around it names the download -->
                <ImageWithFallback
                  alt=""
                  max-height="230"
                  height="230"
                  contain
                  :src="$config.public.publicUrl + download.imagePath"
                  data-testid="preview-image"
                />
              </a>
              <p
                v-if="download.description"
                class="download-description text-body-2 text-medium-emphasis mt-4"
                data-testid="download-description"
              >
                {{ download.description }}
              </p>
            </template>
            <template #widget-content-action>
              <VBtn
                :href="fileUrl(download)"
                :download="download.filename"
                :prepend-icon="mdiDownload"
                color="primary"
                variant="flat"
                class="flex-grow-1"
                data-testid="download-link"
                target="_blank"
              >
                <template v-if="download.fileSize === null">
                  {{ $t('pages.downloads.download') }}
                </template>
                <template v-else>
                  {{
                    $t('pages.downloads.downloadWithSize', {
                      size: formatSize(download.fileSize),
                    })
                  }}
                </template>
              </VBtn>
            </template>
          </LayoutWidget>
        </LayoutWidgetGrid>
      </VCol>

      <!-- Empty State for No Servers -->
      <VCol v-if="!downloads || downloads.length === 0" cols="12">
        <LayoutWidget :enable-header="false">
          <template #widget-content>
            <VRow class="align-center">
              <VCol cols="12" class="text-center">
                <VIcon
                  :icon="mdiServerOff"
                  size="64"
                  color="grey-lighten-1"
                  class="mb-4"
                />
                <div class="text-h6 text-grey-lighten-1">
                  {{ $t('pages.downloads.noDownloads') }}
                </div>
              </VCol>
            </VRow>
          </template>
        </LayoutWidget>
      </VCol>
    </VRow>

    <!-- Server Form Dialog -->
    <DialogDownloads
      v-if="$downloads.isAllowedToAdd.value"
      v-model="isDialogEditAddOpen"
      @save="refresh"
      @edit="refresh"
    />

    <!-- Delete Confirmation Dialog -->
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.name"
      @confirm="onConfirmRemove"
    />
  </div>
</template>

<script lang="ts" setup>
import { mdiDownload, mdiServerOff } from '@mdi/js'
import DialogDownloads from '~/components/dialogs/pages/DialogDownloads.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import useDownloads from '~/composables/pages/general/useDownloads'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import { type ListDownloadsEntry } from '@repo/shared/src/api/general/downloads/listDownloads.schema'
import ImageWithFallback from '~/components/common/ImageWithFallback.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import formatFileSize from '~/utils/formatFileSize'

// Page setup
const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.general.downloads'), // Add translation key
})

const $config = useRuntimeConfig()
const $downloads = useDownloads()
const fileUrl = (download: ListDownloadsEntry) =>
  $config.public.publicUrl + download.filePath
const formatSize = (fileSize: number) =>
  formatFileSize(fileSize, $i18n.locale.value)
const { openAdd, isDialogEditAddOpen } = useEditAddDialog<ListDownloadsEntry>()

const { data: downloads, refresh } = await useAsyncData(
  'downloads-list',
  async () => {
    return await $downloads.apiList()
  },
)
useLiveUpdates(LiveUpdateTopic.DOWNLOADS, refresh)

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<ListDownloadsEntry>()
const onConfirmRemove = async (download: ListDownloadsEntry) => {
  const success = await $downloads.apiDelete(download.id)
  if (success) {
    await refresh()
  }
}
</script>

<style lang="scss" scoped>
.download {
  // the actions stay at the bottom, so the buttons of a row line up
  display: flex;
  flex-direction: column;

  // Long names wrap onto a second line instead of being cut off. VToolbar sets the height
  // of its content inline, so it only grows with the title through !important.
  :deep(.v-toolbar__content) {
    height: auto !important;
    min-height: 56px;
  }

  :deep(.v-toolbar-title__placeholder) {
    white-space: normal;
  }

  :deep(.widget-title) {
    margin-block: 12px;
  }
}

.download-image-link {
  display: block;
}

.download-description {
  // keeps the line breaks of the description
  white-space: pre-line;
}
</style>
