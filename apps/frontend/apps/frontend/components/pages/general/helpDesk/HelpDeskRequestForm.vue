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
    <!-- the answer may already be in the FAQ, so the crew need not be asked -->
    <div v-if="matches.length" class="mb-4" data-testid="help-desk-faq-matches">
      <p class="text-body-2">{{ $t('pages.helpDesk.faqMatches') }}</p>
      <ul>
        <li v-for="match in matches" :key="match.id">
          <NuxtLink :to="`/general/faq#${match.id}`">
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
  HelpDeskCategory,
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

const emit = defineEmits<{
  submit: [body: CreateHelpDeskTicketBodySchema]
}>()

const $i18n = useI18n()

const category = ref<HelpDeskCategory>(HelpDeskCategory.HARDWARE)
const text = ref('')

const faqSections = ref<MarkdownSection[]>([])
const matches = ref<MarkdownSection[]>([])

const $markup = useMarkup()
const $config = useRuntimeConfig()

// a FAQ that does not load only means no suggestions, the request can still be sent
onMounted(async () => {
  try {
    const faq = await $markup.apiDetail('faq')
    if (faq) {
      const html = markdownFactory($config.public.apiUrl)(faq.content)
      faqSections.value = markdownSections(html, 2).sections
    }
  } catch {
    faqSections.value = []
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

// the backend refuses a text of whitespace only, so the form says so before it asks
const ruleFilled = (value: string) =>
  value.trim().length > 0 || $i18n.t('pages.helpDesk.form.textRequired')

const onSubmit = async (event: SubmitEventPromise) => {
  // a failed rule shows its message at the field
  const { valid } = await event
  if (!valid) {
    return
  }
  emit('submit', { category: category.value, text: text.value.trim() })
}

// the page clears the form once the ticket was created, a refused one keeps what was typed
const reset = () => {
  text.value = ''
}

defineExpose({ reset })
</script>
