<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.downloads.dialog.header')"
    @save="onSave"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.name"
            name="text"
            :label="$t('pages.downloads.dialog.name')"
            autocomplete="new-text"
            :counter="DOWNLOAD_NAME_MAX_LENGTH"
            :maxlength="DOWNLOAD_NAME_MAX_LENGTH"
            :rules="[ruleRequireName]"
            type="text"
          />
        </VCol>
        <VCol cols="12">
          <VTextarea
            v-model="model.description"
            name="description"
            :label="$t('pages.downloads.dialog.description')"
            rows="2"
            auto-grow
          />
        </VCol>
        <VCol cols="12">
          <VBtnToggle
            v-model="source"
            mandatory
            color="primary"
            variant="outlined"
            divided
            :aria-label="$t('pages.downloads.dialog.source')"
          >
            <VBtn value="file" data-testid="source-file">
              {{ $t('pages.downloads.dialog.sourceFile') }}
            </VBtn>
            <VBtn value="link" data-testid="source-link">
              {{ $t('pages.downloads.dialog.sourceLink') }}
            </VBtn>
          </VBtnToggle>
        </VCol>
        <VCol v-if="source === 'file'" cols="12">
          <VFileInput
            v-model="model.file"
            name="file"
            :label="$t('pages.downloads.dialog.file')"
            :rules="[ruleRequire]"
          />
        </VCol>
        <template v-else>
          <VCol cols="12">
            <VTextField
              v-model="model.url"
              name="url"
              :label="$t('pages.downloads.dialog.url')"
              autocomplete="off"
              :rules="[ruleRequire, ruleUrlLength, ruleUrl]"
              type="text"
            />
          </VCol>
          <VCol cols="12" sm="6">
            <VTextField
              v-model="model.size"
              name="size"
              :label="$t('pages.downloads.dialog.size')"
              autocomplete="off"
              inputmode="numeric"
              :rules="[ruleSize]"
              type="text"
            />
          </VCol>
          <VCol cols="12" sm="6">
            <VTextField
              v-model="model.checksum"
              name="checksum"
              :label="$t('pages.downloads.dialog.checksum')"
              autocomplete="off"
              :rules="[ruleChecksum]"
              type="text"
            />
          </VCol>
        </template>
        <VCol cols="12">
          <VFileInput
            v-model="model.image"
            name="image"
            :label="$t('pages.downloads.dialog.image')"
            :rules="[ruleRequire]"
            accept="image/png,image/jpeg,image/bmp,image/webp"
          />
        </VCol>
        <VCol lg="4" sm="6" cols="12" class="align-self-center">
          <VImg
            v-if="imagePreview && model.image"
            :key="model.image.name"
            :src="imagePreview"
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useFormRules from '~/composables/utils/useFormRules'
import type { LayoutWidgetFormProps } from '~/components/layout/Widget/layoutWidgetForm.props'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useDownloads from '~/composables/pages/general/useDownloads'
import {
  DOWNLOAD_CHECKSUM_PATTERN,
  DOWNLOAD_URL_MAX_LENGTH,
  isAllowedDownloadUrl,
} from '@repo/shared/src/api/general/downloads/downloadUrl'
import { DOWNLOAD_NAME_MAX_LENGTH } from '@repo/shared/src/api/general/downloads/createDownloads.schema'

const { ruleRequire } = useFormRules()

export interface Props extends LayoutWidgetFormProps {
  modelValue: boolean
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)

const dialogClose = () => {
  isDialogOpen.value = false
}

const emptyModel = () => ({
  name: '',
  description: '',
  image: null as File | null,
  file: null as File | null,
  url: '',
  size: '',
  checksum: '',
})
const model = ref(emptyModel())
const source = ref<'file' | 'link'>('file')

const resetForm = () => {
  model.value = emptyModel()
  source.value = 'file'
}

const $i18n = useI18n()
// The example path goes into the message as a parameter, since the compiled messages turn its two leading backslashes
// into one.
const SHARE_EXAMPLE = String.raw`\\server\share`
// the backend trims the name and refuses a blank one
const ruleRequireName = (value: string) => ruleRequire(value.trim())
// size and checksum are optional, so an empty value passes and the backend stores none
const ruleUrl = (value: string) =>
  isAllowedDownloadUrl(value.trim()) ||
  $i18n.t('pages.downloads.dialog.urlInvalid', { example: SHARE_EXAMPLE })
// the backend refuses a longer link, as the database column holds no more
const ruleUrlLength = (value: string) =>
  value.trim().length <= DOWNLOAD_URL_MAX_LENGTH ||
  $i18n.t('pages.downloads.dialog.urlTooLong', {
    max: DOWNLOAD_URL_MAX_LENGTH,
  })
const ruleSize = (value: string) => {
  const size = value.trim()
  return (
    size === '' ||
    (/^\d+$/.test(size) && Number.isSafeInteger(Number(size))) ||
    $i18n.t('pages.downloads.dialog.sizeInvalid')
  )
}
const ruleChecksum = (value: string) =>
  value.trim() === '' ||
  DOWNLOAD_CHECKSUM_PATTERN.test(value.trim()) ||
  $i18n.t('pages.downloads.dialog.checksumInvalid')

const $downloads = useDownloads()
// add
const onSave = async () => {
  // only the fields of the chosen source are sent, so a hidden field cannot make the download both
  const { description, image } = model.value
  const name = model.value.name.trim()
  const body =
    source.value === 'file'
      ? { name, description, file: model.value.file, image }
      : {
          name,
          description,
          url: model.value.url.trim(),
          size: model.value.size.trim(),
          checksum: model.value.checksum.trim(),
          image,
        }
  const response = await $downloads.apiCreate(body)
  if (response) {
    $emit('save', {
      ...body,
      id: response.id,
    })
    resetForm()
    dialogClose()
  }
}

const imagePreview = ref()
watch(
  () => model.value.image,
  (newValue) => {
    if (newValue) {
      const reader = new FileReader()
      reader.onload = (e) => {
        imagePreview.value = e.target!.result
      }
      reader.readAsDataURL(newValue)
    }
  },
  { immediate: true, deep: true },
)
</script>
