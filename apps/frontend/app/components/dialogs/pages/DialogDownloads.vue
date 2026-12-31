<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.downloads.dialog.header')"
    :edit-title="$t('pages.downloads.dialog.editHeader')"
    :is-edit="isEdit"
    @save="onSave"
    @edit="onEdit"
  >
    <template #default="{ isSaving }">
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
        <VCol cols="12" sm="6">
          <VSelect
            v-model="model.categoryId"
            :items="categories"
            item-title="name"
            item-value="id"
            :label="$t('pages.downloads.dialog.category')"
            :hint="$t('pages.downloads.dialog.categoryHint')"
            persistent-hint
            clearable
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VAutocomplete
            v-model="model.gameName"
            :items="gameNames"
            :label="$t('pages.downloads.dialog.game')"
            :hint="$t('pages.downloads.dialog.gameHint')"
            persistent-hint
            clearable
          />
        </VCol>
        <VCol cols="12">
          <VSwitch
            v-model="model.isMustHave"
            :label="$t('pages.downloads.dialog.mustHave')"
            :hint="$t('pages.downloads.dialog.mustHaveHint')"
            persistent-hint
            color="primary"
            hide-details="auto"
          />
        </VCol>
        <VCol v-if="agentFile" cols="12">
          <VAlert
            type="info"
            variant="tonal"
            density="compact"
            data-testid="agent-file"
          >
            {{
              $t('pages.downloads.dialog.agentFile', {
                name: agentFile.name,
                size: formatBytes(agentFile.size, $i18n.locale.value),
              })
            }}
          </VAlert>
        </VCol>
        <VCol v-else cols="12">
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
        <VCol v-if="!agentFile && source === 'file'" cols="12">
          <VFileInput
            v-model="model.file"
            name="file"
            :label="$t('pages.downloads.dialog.file')"
            :hint="isFileKept ? $t('pages.downloads.dialog.keepFile') : ''"
            :persistent-hint="isFileKept"
            :rules="isFileKept ? [] : [ruleRequire]"
          />
        </VCol>
        <template v-else-if="!agentFile">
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
              :hint="sizeHint"
              :persistent-hint="Boolean(sizeHint)"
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
            :hint="isEdit ? $t('pages.downloads.dialog.keepImage') : ''"
            :persistent-hint="isEdit"
            :rules="isEdit ? [] : [ruleRequire]"
            accept="image/png,image/jpeg,image/webp"
          />
        </VCol>
        <VCol lg="4" sm="6" cols="12" class="align-self-center">
          <VImg
            v-if="imagePreview && model.image"
            :key="model.image.name"
            :src="imagePreview"
          />
          <VImg
            v-else-if="data"
            :src="$config.public.publicUrl + data.imagePath"
            data-testid="current-image"
          />
        </VCol>
        <!-- The upload sends no progress, so the bar runs without one; a file of some GB takes minutes. -->
        <VCol
          v-if="isSaving && source === 'file' && model.file"
          cols="12"
          data-testid="download-uploading"
        >
          <VProgressLinear indeterminate color="primary" />
          <p class="text-body-2 text-medium-emphasis mt-2">
            {{ $t('pages.downloads.dialog.uploading') }}
          </p>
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
import useFillOnOpen from '~/composables/utils/useFillOnOpen'
import useDownloads from '~/composables/pages/general/useDownloads'
import useGames from '~/composables/admin/useGames'
import type { DownloadCategory } from '@repo/shared/src/api/admin/downloadCategories/downloadCategories.schema'
import formatBytes from '~/utils/formatBytes'
import {
  DOWNLOAD_CHECKSUM_PATTERN,
  DOWNLOAD_URL_MAX_LENGTH,
  isAllowedDownloadUrl,
} from '@repo/shared/src/api/general/downloads/downloadUrl'
import { DOWNLOAD_NAME_MAX_LENGTH } from '@repo/shared/src/api/general/downloads/createDownloads.schema'
import type { ListDownloadsEntry } from '@repo/shared/src/api/general/downloads/listDownloads.schema'

const { ruleRequire } = useFormRules()

export interface Props extends LayoutWidgetFormProps {
  modelValue: boolean
  data?: ListDownloadsEntry
  // a loose file of the download agent to publish, for an add only
  agentFile?: { name: string; size: number }
  // the page loads them for an editor, in their order
  categories?: readonly DownloadCategory[]
}

const props = withDefaults(defineProps<Props>(), {
  data: undefined,
  agentFile: undefined,
  categories: () => [],
})
const isEdit = computed(() => Boolean(props.data))
const $config = useRuntimeConfig()
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)

const dialogClose = () => {
  isDialogOpen.value = false
}

interface DownloadModel {
  name: string
  description: string
  image: File | null
  file: File | null
  url: string
  size: string
  checksum: string
  categoryId: number | null
  gameName: string | null
  isMustHave: boolean
}
const emptyModel = (): DownloadModel => ({
  name: '',
  description: '',
  image: null,
  file: null,
  url: '',
  size: '',
  checksum: '',
  categoryId: null,
  gameName: null,
  isMustHave: false,
})
const model = ref(emptyModel())
const source = ref<'file' | 'link'>('file')

const resetForm = () => {
  model.value = emptyModel()
  source.value = 'file'
}

// An edit starts from the download as it is, the files stay unless a new one is chosen
useFillOnOpen(props, (download) => {
  if (!download) {
    resetForm()
    // the file name without its extension is a start for the name
    model.value.name = props.agentFile?.name.replace(/\.[^.]*$/, '') ?? ''
    return
  }
  model.value = {
    ...emptyModel(),
    name: download.name,
    description: download.description ?? '',
    url: download.url ?? '',
    size:
      download.url !== null && download.size !== null
        ? String(download.size)
        : '',
    checksum: download.url !== null ? (download.checksum ?? '') : '',
    categoryId: download.categoryId,
    gameName: download.gameName,
    isMustHave: download.isMustHave,
  }
  source.value = download.url === null ? 'file' : 'link'
})
// a file download keeps its file without a new one, a link turned into a file needs one
const isFileKept = computed(() => props.data?.url === null)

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
// the size in bytes read as KiB, MiB or GiB, so a mistyped digit shows
const sizeHint = computed(() => {
  const size = model.value.size.trim()
  if (!/^\d+$/.test(size) || !Number.isSafeInteger(Number(size))) {
    return ''
  }
  return formatBytes(Number(size), $i18n.locale.value)
})
const ruleChecksum = (value: string) =>
  value.trim() === '' ||
  DOWNLOAD_CHECKSUM_PATTERN.test(value.trim()) ||
  $i18n.t('pages.downloads.dialog.checksumInvalid')

const $downloads = useDownloads()

// The game list belongs to another permission, so an editor without it keeps the game the download has but cannot pick another.
const $games = useGames()
const knownGameNames = ref<readonly string[]>([])
const loadGameNames = async () => {
  if (!$games.isAllowedToList.value) {
    return
  }
  const games = await $games.apiList()
  if (games) {
    knownGameNames.value = games.map(({ name }) => name)
  }
}
watch(
  isDialogOpen,
  async (isOpen) => {
    if (isOpen) {
      await loadGameNames()
    }
  },
  { immediate: true },
)
const gameNames = computed(() => {
  const { gameName } = model.value
  return gameName === null || knownGameNames.value.includes(gameName)
    ? knownGameNames.value
    : [gameName, ...knownGameNames.value]
})
// only the fields of the chosen source are sent, so a hidden field cannot make the download both
const formBody = () => {
  const { description, image, categoryId, gameName, isMustHave } = model.value
  // The edit is a full save, so these go out every time and an emptied one resets.
  const grouping = { categoryId, gameName, isMustHave }
  const name = model.value.name.trim()
  if (props.agentFile) {
    return { name, description, image, agentFile: props.agentFile, ...grouping }
  }
  return source.value === 'file'
    ? { name, description, file: model.value.file, image, ...grouping }
    : {
        name,
        description,
        url: model.value.url.trim(),
        size: model.value.size.trim(),
        checksum: model.value.checksum.trim(),
        image,
        ...grouping,
      }
}

// add
const onSave = async () => {
  const body = formBody()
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

const onEdit = async () => {
  const { data } = props
  if (!data) {
    return
  }
  const response = await $downloads.apiEdit(data.id, formBody())
  if (response) {
    $emit('edit')
    dialogClose()
  }
}

const imagePreview = ref()
watch(
  () => model.value.image,
  (newValue) => {
    if (newValue) {
      const reader = new FileReader()
      reader.onload = () => {
        imagePreview.value = reader.result
      }
      reader.readAsDataURL(newValue)
    }
  },
  { immediate: true, deep: true },
)
</script>
