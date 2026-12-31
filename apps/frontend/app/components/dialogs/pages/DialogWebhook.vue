<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.settings.webhooks.dialog.header')"
    :edit-title="$t('pages.settings.webhooks.dialog.editHeader')"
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
            :label="$t('pages.settings.webhooks.dialog.name')"
            :counter="WEBHOOK_NAME_MAX_LENGTH"
            :maxlength="WEBHOOK_NAME_MAX_LENGTH"
            :rules="[ruleFilled]"
          />
        </VCol>
        <VCol cols="12">
          <!-- The stored URL is a secret the list never shows, so an edit starts empty and keeps it unless a new one
               is typed. -->
          <VTextField
            v-model="model.url"
            name="url"
            type="url"
            autocomplete="off"
            :label="$t('pages.settings.webhooks.dialog.url')"
            :placeholder="data?.urlHint"
            :hint="
              isEdit
                ? $t('pages.settings.webhooks.dialog.urlKeepHint')
                : $t('pages.settings.webhooks.dialog.urlHint')
            "
            persistent-hint
            persistent-placeholder
            :maxlength="WEBHOOK_URL_MAX_LENGTH"
            :rules="[ruleUrl]"
            :error-messages="urlError"
            @update:model-value="urlError = ''"
          />
        </VCol>
        <VCol cols="12">
          <VSelect
            v-model="model.format"
            name="format"
            :label="$t('pages.settings.webhooks.dialog.format')"
            :items="formatItems"
            :hint="$t('pages.settings.webhooks.dialog.formatHint')"
            persistent-hint
          />
        </VCol>
        <VCol cols="12">
          <p class="text-body-2 text-medium-emphasis">
            {{ $t('pages.settings.webhooks.dialog.events') }}
          </p>
          <VCheckbox
            v-for="(kind, index) in eventKinds"
            :key="kind"
            v-model="model.events"
            :value="kind"
            :label="$t(`pages.settings.webhooks.events.${kind}`)"
            :rules="index === eventKinds.length - 1 ? [ruleEvents] : []"
            :hide-details="index === eventKinds.length - 1 ? 'auto' : true"
            density="compact"
          />
        </VCol>
        <VCol cols="12">
          <VSwitch
            v-model="model.isActive"
            name="isActive"
            color="primary"
            :label="$t('pages.settings.webhooks.dialog.isActive')"
            :hint="$t('pages.settings.webhooks.dialog.isActiveHint')"
            persistent-hint
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useWebhooks from '~/composables/admin/useWebhooks'
import useFillOnOpen from '~/composables/utils/useFillOnOpen'
import useFormRules from '~/composables/utils/useFormRules'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import {
  WEBHOOK_NAME_MAX_LENGTH,
  WEBHOOK_URL_MAX_LENGTH,
  WebhookEventKind,
  WebhookFormat,
  type CreateWebhookBody,
  type EditWebhookBody,
  type WebhookItem,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'

interface Props {
  modelValue: boolean
  // null adds a webhook
  data: WebhookItem | null
}

interface WebhookForm {
  name: string
  // empty on an edit keeps the stored URL
  url: string
  format: WebhookFormat
  events: WebhookEventKind[]
  isActive: boolean
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  'update:modelValue': [isOpen: boolean]
  'saved': []
}>()
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()
const { ruleFilled } = useFormRules()
const $webhooks = useWebhooks()

const eventKinds = Object.values(WebhookEventKind)
const formatItems = computed(() =>
  Object.values(WebhookFormat).map((format) => ({
    value: format,
    title: $i18n.t(`pages.settings.webhooks.formats.${format}`),
  })),
)

const isEdit = computed(() => {
  return props.data !== null
})

// A new webhook gets every event, as most receivers want both
const createForm = (data: WebhookItem | null | undefined): WebhookForm => ({
  name: data?.name ?? '',
  url: '',
  format: data?.format ?? WebhookFormat.JSON,
  events: data ? [...data.events] : [...eventKinds],
  isActive: data?.isActive ?? true,
})
const model = ref<WebhookForm>(createForm(props.data))
// the refusal of the server, shown under the field until the URL changes
const urlError = ref('')

useFillOnOpen(props, (data) => {
  model.value = createForm(data)
  urlError.value = ''
})

// The server refuses anything but https too, this only says so before the request.
const isHttps = (url: string) => url.trim().toLowerCase().startsWith('https://')
const ruleUrl = (value: string) => {
  if (value.trim() === '') {
    return isEdit.value ? true : $i18n.t('form.validation.required')
  }
  return isHttps(value) ? true : $i18n.t('fetch.errors.webhookUrlNotHttps')
}
const ruleEvents = (value: readonly WebhookEventKind[]) =>
  value.length > 0
    ? true
    : $i18n.t('pages.settings.webhooks.dialog.eventsRequired')

// The URL's refusals belong to its field, so the dialog stays open for another URL.
const URL_ERROR_CODES = [
  'webhookUrlNotPublic',
  'webhookUrlNotHttps',
  'webhookUrlCredentials',
] as const
const isUrlErrorCode = (
  code: unknown,
): code is (typeof URL_ERROR_CODES)[number] =>
  URL_ERROR_CODES.some((urlCode) => urlCode === code)
const showUrlError = (code: unknown) => {
  if (!isUrlErrorCode(code)) {
    return false
  }
  urlError.value = $i18n.t(`fetch.errors.${code}`)
  return true
}

// null for a form the rules refuse
const toBody = (): CreateWebhookBody | EditWebhookBody | null => {
  const name = model.value.name.trim()
  const url = model.value.url.trim()
  const { format, events, isActive } = model.value
  if (name === '' || events.length === 0) {
    return null
  }
  if (url === '') {
    return isEdit.value ? { name, format, events: [...events], isActive } : null
  }
  if (!isHttps(url)) {
    return null
  }
  return { name, url, format, events: [...events], isActive }
}

const onSubmit = async () => {
  const body = toBody()
  // the rules refuse it before, this keeps a bypassed validation from sending it
  if (!body) {
    return
  }
  const isSaved = await $webhooks.apiSave(body, props.data?.id, showUrlError)
  if (!isSaved) {
    return
  }
  $emit('saved')
  isDialogOpen.value = false
}
</script>
