<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.sponsorsAdmin.dialog.header')"
    :edit-title="$t('pages.sponsorsAdmin.dialog.editHeader')"
    :is-edit="isEdit"
    @save="onSubmit"
    @edit="onSubmit"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.name"
            name="name"
            :label="$t('pages.sponsorsAdmin.dialog.name')"
            :counter="SPONSOR_NAME_MAX_LENGTH"
            :maxlength="SPONSOR_NAME_MAX_LENGTH"
            :rules="[ruleName]"
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.link"
            name="link"
            type="url"
            :label="$t('pages.sponsorsAdmin.dialog.link')"
            :hint="$t('pages.sponsorsAdmin.dialog.linkHint')"
            :counter="SPONSOR_LINK_MAX_LENGTH"
            :maxlength="SPONSOR_LINK_MAX_LENGTH"
            :rules="[ruleLink]"
            persistent-hint
          />
        </VCol>
        <VCol cols="12">
          <VFileInput
            v-model="model.logo"
            name="logo"
            :label="$t('pages.sponsorsAdmin.dialog.logo')"
            accept="image/png,image/jpeg,image/webp"
          />
        </VCol>
        <VCol v-if="data?.logoUrl" cols="12">
          <!-- a chosen logo replaces the old one anyway -->
          <VCheckbox
            v-model="model.removeLogo"
            name="removeLogo"
            :label="$t('pages.sponsorsAdmin.dialog.removeLogo')"
            :disabled="Boolean(model.logo)"
            hide-details
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useSponsorsAdmin from '~/composables/pages/admin/useSponsorsAdmin'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import type { SponsorEntry } from '@repo/shared/src/api/general/sponsors/listSponsors.schema'
import {
  SPONSOR_LINK_MAX_LENGTH,
  SPONSOR_NAME_MAX_LENGTH,
  type SponsorBody,
} from '@repo/shared/src/api/admin/sponsors/sponsorsAdmin.schema'

interface Props {
  modelValue: boolean
  // null adds a sponsor
  data: SponsorEntry | null
}

interface SponsorForm {
  name: string
  // empty for no link
  link: string
  logo: File | null
  removeLogo: boolean
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  'update:modelValue': [isOpen: boolean]
  'saved': []
}>()
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()
const $sponsors = useSponsorsAdmin()

const isEdit = computed(() => {
  return Boolean(props.data)
})

const createForm = (): SponsorForm => ({
  name: props.data?.name ?? '',
  link: props.data?.link ?? '',
  logo: null,
  removeLogo: false,
})
const model = ref<SponsorForm>(createForm())

// The form shows the sponsor whenever the dialog opens, not what was left in it when it closed
watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    model.value = createForm()
  }
})

// the backend refuses a name of only spaces as well
const ruleName = (value: string) =>
  value.trim() === '' ? $i18n.t('form.validation.required') : true
// the same pattern as the schema: only http and https links are opened from the start page
const linkPattern = /^https?:\/\/\S+$/i
const ruleLink = (value: string) =>
  value.trim() === '' || linkPattern.test(value.trim())
    ? true
    : $i18n.t('pages.sponsorsAdmin.dialog.linkInvalid')

// null for a link the rule refuses
const toBody = (): SponsorBody | null => {
  const name = model.value.name.trim()
  const link = model.value.link.trim()
  if (name === '' || (link !== '' && !linkPattern.test(link))) {
    return null
  }
  return { name, link: link === '' ? null : link }
}

const onSubmit = async () => {
  const body = toBody()
  // the rules refuse it before, this keeps a bypassed validation from sending it
  if (!body) {
    return
  }
  const response = await $sponsors.apiSave(body, props.data?.id)
  if (!response) {
    return
  }
  // The sponsor is saved whatever happens to its logo, so the list shows it either way. The dialog closes, since
  // saving a new sponsor again would add it twice.
  const { logo, removeLogo } = model.value
  if (logo) {
    await $sponsors.apiSetLogo(response.id, logo)
  } else if (removeLogo) {
    await $sponsors.apiRemoveLogo(response.id)
  }
  $emit('saved')
  isDialogOpen.value = false
}
</script>
