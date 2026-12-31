<template>
  <div class="downloads-page">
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
            :data-highlight-id="download.id"
            :class="{ 'is-highlighted': highlightedId === String(download.id) }"
            class="download"
          >
            <!-- in the header, away from the download button, so it is not hit by mistake -->
            <template #widget-header-action>
              <ButtonEdit
                v-if="$downloads.isAllowedToEdit.value"
                :label="download.name"
                @click.stop="openEdit(download)"
              />
              <ButtonDelete
                v-if="$downloads.isAllowedToDelete.value"
                :label="download.name"
                @click.stop="onDelete(download)"
              />
            </template>
            <template #widget-content>
              <a
                v-if="countedUrl(download)"
                :href="countedUrl(download)"
                :download="isLink(download) ? undefined : download.filename"
                :target="linkTarget(download)"
                :rel="linkRel(download)"
                :aria-label="
                  isLink(download)
                    ? $t('pages.downloads.openName', { name: download.name })
                    : $t('pages.downloads.downloadName', {
                        name: download.name,
                      })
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
              <code
                v-if="isCopyOnly(download)"
                class="download-path d-block text-caption mt-4"
                data-testid="download-path"
              >
                {{ download.url }}
              </code>
              <!-- only the downloads editors get the count -->
              <VChip
                v-if="download.fetchCount !== null"
                size="small"
                :prepend-icon="mdiCounter"
                class="mt-4"
                data-testid="download-fetch-count"
              >
                {{
                  $t(
                    'pages.downloads.fetchCount',
                    { count: download.fetchCount },
                    download.fetchCount,
                  )
                }}
              </VChip>
              <div
                v-if="download.checksum"
                class="d-flex align-center mt-4"
                data-testid="download-checksum"
              >
                <!-- the label keeps its line, "SHA-256" would break at its hyphen next to the long checksum -->
                <span
                  class="text-caption text-medium-emphasis text-no-wrap flex-shrink-0 mr-2"
                >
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
                :href="countedUrl(download)"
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
                :href="countedUrl(download)"
                :prepend-icon="mdiOpenInNew"
                color="primary"
                variant="flat"
                class="flex-grow-1"
                data-testid="download-link"
                :target="linkTarget(download)"
                :rel="linkRel(download)"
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
                v-else-if="isCopyOnly(download)"
                :prepend-icon="mdiContentCopy"
                color="primary"
                variant="flat"
                class="flex-grow-1"
                data-testid="download-copy"
                @click="$copy.copy(download.url)"
              >
                {{
                  isNetworkPath(download)
                    ? $t('pages.downloads.copyPath')
                    : $t('pages.downloads.copyLink')
                }}
              </VBtn>
            </template>
          </LayoutWidget>
        </LayoutWidgetGrid>
      </VCol>

      <VCol v-if="isLoadFailed" cols="12">
        <LoadFailed :on-retry="refresh" />
      </VCol>

      <!-- without downloads -->
      <VCol v-else-if="downloads.length === 0" cols="12">
        <LayoutWidget :enable-header="false">
          <template #widget-content>
            <VRow class="align-center">
              <VCol cols="12" class="text-center">
                <VIcon
                  :icon="mdiDownloadOff"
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

    <!-- the dialog to add or edit a download -->
    <DialogDownloads
      v-if="$downloads.isAllowedToAdd.value || $downloads.isAllowedToEdit.value"
      v-model="isDialogEditAddOpen"
      :data="editData"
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
  mdiCounter,
  mdiDownload,
  mdiDownloadOff,
  mdiOpenInNew,
} from '@mdi/js'
import DialogDownloads from '~/components/dialogs/pages/DialogDownloads.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import useDownloads from '~/composables/pages/general/useDownloads'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import type { ListDownloadsEntry } from '@repo/shared/src/api/general/downloads/listDownloads.schema'
import ImageWithFallback from '~/components/common/ImageWithFallback.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useHighlight from '~/composables/utils/useHighlight'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import LoadFailed from '~/components/common/LoadFailed.vue'
import formatBytes from '~/utils/formatBytes'
import useCopy from '~/composables/utils/useCopy'
import {
  downloadHref,
  isAllowedDownloadUrl,
  isOpenableDownloadUrl,
} from '@repo/shared/src/api/general/downloads/downloadUrl'

// Page setup
const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.general.downloads'), // Add translation key
})

const $config = useRuntimeConfig()
const $downloads = useDownloads()
// An upload and an openable link go through the backend, which counts the fetch; any other link is only copied.
const countedUrl = (download: ListDownloadsEntry) => {
  const { href, isCopied } = downloadHref(download)
  return isCopied ? undefined : `${$config.public.apiUrl}${href}`
}
const $copy = useCopy()

const isLink = (download: ListDownloadsEntry) => download.url !== null
const isOpenable = (download: ListDownloadsEntry) =>
  download.url !== null && isOpenableDownloadUrl(download.url)
const isCopyOnly = (
  download: ListDownloadsEntry,
): download is ListDownloadsEntry & { url: string } =>
  download.url !== null &&
  !isOpenableDownloadUrl(download.url) &&
  isAllowedDownloadUrl(download.url)
// A UNC path like \\server\share is a path, not a link.
const isNetworkPath = (download: ListDownloadsEntry) =>
  download.url?.startsWith('\\\\') ?? false
// A file shows the size read from the disk, so a file that went missing shows none; a link shows the size typed for it.
const displaySize = (download: ListDownloadsEntry) => {
  const bytes = isLink(download) ? download.size : download.fileSize
  return bytes === null ? null : formatBytes(bytes, $i18n.locale.value)
}
// The Steam client takes a steam:// link and the page stays, so a new tab would be left empty.
const opensNewTab = (download: ListDownloadsEntry) =>
  download.url === null || !/^steam:\/\//i.test(download.url)
const linkTarget = (download: ListDownloadsEntry) =>
  opensNewTab(download) ? '_blank' : undefined
const linkRel = (download: ListDownloadsEntry) =>
  opensNewTab(download) ? 'noopener' : undefined
const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<ListDownloadsEntry>()

const { data, refresh } = await useAsyncData('downloads-list', async () => {
  return await $downloads.apiList()
})
// a failed reload keeps the downloads shown
const downloads = useLastLoaded(data, [])
const isLoadFailed = useLoadFailed(data)
useLiveUpdates(LiveUpdateTopic.DOWNLOADS, refresh)
const { highlightedId } = useHighlight(computed(() => Boolean(data.value)))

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

.download-path,
.download-checksum {
  // a checksum has no spaces, so it breaks anywhere instead of widening the card
  overflow-wrap: anywhere;
}

.download-description {
  // keeps the line breaks of the description
  white-space: pre-line;
}
</style>
