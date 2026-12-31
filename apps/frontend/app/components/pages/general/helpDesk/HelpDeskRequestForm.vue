<template>
  <VForm
    validate-on="submit"
    data-testid="help-desk-form"
    @submit.prevent="onSubmit"
  >
    <VSelect
      v-model="category"
      :items="categoryItems"
      :label="$t('pages.helpDesk.form.category')"
      :rules="[ruleCategory]"
      name="category"
      data-testid="help-desk-category"
    />
    <VTextarea
      v-model="text"
      :label="$t('pages.helpDesk.form.text')"
      :rules="[ruleFilled]"
      :counter="HELP_DESK_TEXT_MAX_LENGTH"
      :maxlength="HELP_DESK_TEXT_MAX_LENGTH"
      name="text"
      rows="3"
      auto-grow
      data-testid="help-desk-text-input"
    />
    <!-- The answer may already be in the FAQ, so the crew need not be asked. The FAQ opens in a new tab, so the typed
         text stays here in case it doesn't help. -->
    <div v-if="matches.length" class="mb-4" data-testid="help-desk-faq-matches">
      <p class="text-body-2">{{ $t('pages.helpDesk.faqMatches') }}</p>
      <ul>
        <li v-for="match in matches" :key="match.id">
          <NuxtLink
            :to="`/general/faq#${match.id}`"
            target="_blank"
            rel="noopener"
          >
            <!-- eslint-disable-next-line vue/no-v-html -- sanitized by markdownFactory -->
            <span v-html="match.html" />
          </NuxtLink>
        </li>
      </ul>
    </div>
    <VBtn
      type="submit"
      color="primary"
      :prepend-icon="mdiSend"
      :loading="isSending"
      data-testid="help-desk-submit"
    >
      {{ $t('pages.helpDesk.form.submit') }}
    </VBtn>
  </VForm>
</template>

<script lang="ts" setup>
import { mdiSend } from '@mdi/js'
import { watchDebounced } from '@vueuse/core'
import type { SubmitEventPromise } from 'vuetify'
import {
  HELP_DESK_TEXT_MAX_LENGTH,
  type HelpDeskCategory,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import type { CreateHelpDeskTicketBodySchema } from '@repo/shared/src/api/general/helpDesk/createHelpDeskTicket.schema'
import { HELP_DESK_CATEGORY_LIST } from '~/utils/helpDeskCategories'
import useMarkup from '~/composables/pages/general/useMarkup'
import markdownFactory from '~/utils/markdownFactory'
import {
  markdownSections,
  type MarkdownSection,
} from '~/utils/markdownHeadings'
import matchFaqQuestions from '~/utils/faqMatches'

// The page's create comes in as a prop, not as an emit, so the form awaits it: the button stays disabled meanwhile, a
// double click sends one ticket, and only a created ticket clears what was typed.
interface Props {
  onSend: (body: CreateHelpDeskTicketBodySchema) => Promise<boolean>
}

const props = defineProps<Props>()

const $i18n = useI18n()

// No category is picked at first: a preset one went along unchanged with every request about something else.
const category = ref<HelpDeskCategory | null>(null)
const text = ref('')

const faqSections = ref<MarkdownSection[]>([])
const matches = ref<MarkdownSection[]>([])

const $markup = useMarkup()
const $config = useRuntimeConfig()

// A FAQ that does not load only means no suggestions, the request can still be sent, so the load shows no error.
onMounted(async () => {
  const faq = await $markup.apiDetail('faq', () => true)
  if (faq) {
    const html = markdownFactory($config.public.apiUrl)(faq.content)
    faqSections.value = markdownSections(html, 2).sections
  }
})

watchDebounced(
  [text, faqSections],
  () => {
    matches.value = matchFaqQuestions(faqSections.value, text.value)
  },
  { debounce: 300 },
)

const categoryItems = computed(() =>
  HELP_DESK_CATEGORY_LIST.map((value) => ({
    value,
    title: $i18n.t(`pages.helpDesk.categories.${value}`),
  })),
)

const ruleCategory = (value: HelpDeskCategory | null) =>
  value !== null || $i18n.t('pages.helpDesk.form.categoryRequired')

// The backend refuses a text of whitespace only, so the form says so before it asks.
const ruleFilled = (value: string) =>
  value.trim().length > 0 || $i18n.t('pages.helpDesk.form.textRequired')

const isSending = ref(false)

const onSubmit = async (event: SubmitEventPromise) => {
  if (isSending.value) {
    return
  }
  isSending.value = true
  try {
    // A failed rule shows its message at the field.
    const { valid } = await event
    if (!valid || category.value === null) {
      return
    }
    const isCreated = await props.onSend({
      category: category.value,
      text: text.value.trim(),
    })
    if (isCreated) {
      text.value = ''
    }
  } finally {
    isSending.value = false
  }
}
</script>
