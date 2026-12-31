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

      <VCol
        v-for="download in downloads"
        :key="download.id"
        cols="12"
        sm="6"
        md="4"
      >
        <LayoutWidget :title="download?.name" :enable-content-actions="true">
          <template #widget-header-action>
            <ButtonDelete
              v-if="$downloads.isAllowedToDelete.value"
              @click.stop="onDelete(download)"
            />
          </template>

          <template #widget-content>
            <ImageWithFallback
              :ref="`img-${download.name}`"
              max-height="230"
              height="230"
              contain
              :src="$config.public.publicUrl + download.imagePath"
              data-testid="preview-image"
            />
          </template>
          <template #widget-content-action>
            <VRow>
              <VCol cols="12" class="text-center">
                <a
                  :href="$config.public.publicUrl + download.filePath"
                  :download="download.fileName"
                  data-testid="download-link"
                  target="_blank"
                >
                  <VBtn>
                    {{ $t('pages.downloads.download') }}
                  </VBtn>
                </a>
              </VCol>
            </VRow>
          </template>
        </LayoutWidget>
      </VCol>

      <!-- Empty State for No Servers -->
      <VCol v-if="!downloads || downloads.length === 0" cols="12">
        <LayoutWidget :enable-header="false">
          <template #widget-content>
            <VRow class="align-center">
              <VCol cols="12" class="text-center">
                <VIcon size="64" color="grey-lighten-1" class="mb-4">
                  mdi-server-off
                </VIcon>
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
      @confirm="onConfirmRemove"
    />
  </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, onUnmounted } from 'vue'
import DialogDownloads from '~/components/dialogs/pages/DialogDownloads.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import useDownloads from '~/composables/pages/general/useDownloads'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import { type ListDownloadsEntry } from '@repo/shared/src/api/general/downloads/listDownloads.schema'
import ImageWithFallback from '~/components/common/ImageWithFallback.vue'

// Page setup
const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.general.downloads'), // Add translation key
})

const $config = useRuntimeConfig()
const $downloads = useDownloads()
const { openAdd, isDialogEditAddOpen } = useEditAddDialog<ListDownloadsEntry>()

const { data: downloads, refresh } = await useAsyncData(
  'downloads-list',
  async () => {
    return await $downloads.apiList()
  },
)

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<ListDownloadsEntry>()
const onConfirmRemove = async (download: ListDownloadsEntry) => {
  const success = await $downloads.apiDelete(download.id)
  if (success) {
    await refresh()
  }
}

const pollingInterval = ref<NodeJS.Timeout | null>(null)
onMounted(() => {
  pollingInterval.value = setInterval(refresh, 5000)
})

onUnmounted(() => {
  if (pollingInterval.value) {
    clearInterval(pollingInterval.value)
  }
})
</script>
