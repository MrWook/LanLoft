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
            :rules="[ruleRequire]"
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
          <VFileInput
            v-model="model.file"
            name="file"
            :label="$t('pages.downloads.dialog.file')"
            :rules="[ruleRequire]"
          />
        </VCol>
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
import { ruleRequire } from '~/utils/formRules'
import type { LayoutWidgetFormProps } from '~/components/layout/Widget/layoutWidgetForm.props'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useDownloads, {
  type DownloadsCreateBody,
} from '~/composables/pages/general/useDownloads'

export interface Props extends LayoutWidgetFormProps {
  modelValue: boolean
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)

const dialogClose = () => {
  isDialogOpen.value = false
}

const model = ref<DownloadsCreateBody>({
  name: '',
  description: '',
  image: null,
  file: null,
})

const resetForm = () => {
  model.value = {
    name: '',
    description: '',
    image: null,
    file: null,
  }
}

const $downloads = useDownloads()
// add
const onSave = async () => {
  const response = await $downloads.apiCreate(model.value)
  if (response) {
    $emit('save', {
      ...model.value,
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
