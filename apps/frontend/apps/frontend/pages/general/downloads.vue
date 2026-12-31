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
            wrap-title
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
                v-if="imageLinkUrl(download)"
                :href="imageLinkUrl(download)"
                :download="isLink(download) ? undefined : download.filename"
                target="_blank"
                rel="noopener"
                :aria-label="
                  $t('pages.downloads.downloadName', { name: download.name })
                "
                class="download-image-link"
                data-testid="download-image-link"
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
              <ImageWithFallback
                v-else
                alt=""
                max-height="230"
                height="230"
                contain
                :src="$config.public.publicUrl + download.imagePath"
                data-testid="preview-image"
              />
              <p
                v-if="download.description"
                class="download-description text-body-2 text-medium-emphasis mt-4"
                data-testid="download-description"
              >
                {{ download.description }}
              </p>
              <div
                v-if="download.checksum"
                class="d-flex align-center mt-4"
                data-testid="download-checksum"
              >
                <span class="text-caption text-medium-emphasis mr-2">
                  {{ $t('pages.downloads.checksum') }}
                </span>
                <code class="download-checksum text-caption">
                  {{ download.checksum }}
                </code>
                <VBtn
                  icon
                  density="comfortable"
                  size="small"
                  variant="text"
                  :aria-label="$t('pages.downloads.copyChecksum')"
                  data-testid="checksum-copy"
                  @click="$copy.copy(download.checksum)"
                >
                  <VIcon :icon="mdiContentCopy" />
                </VBtn>
              </div>
            </template>
            <template #widget-content-action>
              <!-- a stored link is never rendered unless it passed isAllowedDownloadUrl -->
              <VBtn
                v-if="!isLink(download)"
                :href="fileUrl(download)"
                :download="download.filename"
                :prepend-icon="mdiDownload"
                color="primary"
                variant="flat"
                class="flex-grow-1"
                data-testid="download-link"
                target="_blank"
              >
                <template v-if="displaySize(download) === null">
                  {{ $t('pages.downloads.download') }}
                </template>
                <template v-else>
                  {{
                    $t('pages.downloads.downloadWithSize', {
                      size: displaySize(download),
                    })
                  }}
                </template>
              </VBtn>
              <VBtn
                v-else-if="isOpenable(download)"
                :href="download.url!"
                :prepend-icon="mdiOpenInNew"
                color="primary"
                variant="flat"
                class="flex-grow-1"
                data-testid="download-link"
                target="_blank"
                rel="noopener"
              >
                <template v-if="displaySize(download) === null">
                  {{ $t('pages.downloads.openLinkNoSize') }}
                </template>
                <template v-else>
                  {{
                    $t('pages.downloads.openLink', {
                      size: displaySize(download),
                    })
                  }}
                </template>
              </VBtn>
              <!-- a browser cannot open smb:// or a UNC path, so the person pastes it into the file explorer -->
              <VBtn
                v-else-if="isAllowedDownloadUrl(download.url!)"
                :prepend-icon="mdiContentCopy"
                color="primary"
                variant="flat"
                class="flex-grow-1"
                data-testid="download-copy"
                @click="$copy.copy(download.url!)"
              >
                {{ $t('pages.downloads.copyLink') }}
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
import {
  mdiContentCopy,
  mdiDownload,
  mdiOpenInNew,
  mdiServerOff,
} from '@mdi/js'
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
import formatBytes from '~/utils/formatBytes'
import useCopy from '~/composables/utils/useCopy'
import { isAllowedDownloadUrl } from '@repo/shared/src/api/general/downloads/downloadUrl'

// Page setup
const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.general.downloads'), // Add translation key
})

const $config = useRuntimeConfig()
const $downloads = useDownloads()
const fileUrl = (download: ListDownloadsEntry) =>
  $config.public.publicUrl + (download.filePath ?? '')
const $copy = useCopy()

const isLink = (download: ListDownloadsEntry) => download.url !== null
// Browsers open these schemes (steam:// through the Steam client); smb:// and UNC paths they do not.
const isOpenable = (download: ListDownloadsEntry) =>
  download.url !== null &&
  isAllowedDownloadUrl(download.url) &&
  /^(https?|ftp|steam):\/\//i.test(download.url)
// The stored size wins, older rows only have the size read from disk.
const displaySize = (download: ListDownloadsEntry) => {
  const bytes = download.size ?? download.fileSize
  return bytes === null ? null : formatBytes(bytes, $i18n.locale.value)
}
const imageLinkUrl = (download: ListDownloadsEntry) => {
  if (!isLink(download)) {
    return fileUrl(download)
  }
  return isOpenable(download) ? download.url! : undefined
}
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
}

.download-image-link {
  display: block;
}

.download-checksum {
  // a checksum has no spaces, so it breaks anywhere instead of widening the card
  overflow-wrap: anywhere;
}

.download-description {
  // keeps the line breaks of the description
  white-space: pre-line;
}
</style>
