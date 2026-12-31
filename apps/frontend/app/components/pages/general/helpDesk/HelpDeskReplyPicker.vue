<template>
  <!-- Without a saved answer there is nothing to pick, so the dialog shows its field alone. -->
  <VSelect
    v-if="replies.length"
    v-model="picked"
    name="savedAnswer"
    :label="$t('pages.helpDesk.replyPicker.label')"
    :items="replies"
    item-title="title"
    item-value="id"
    clearable
    data-testid="help-desk-reply-picker"
    @update:model-value="onPick"
  />
</template>

<script lang="ts" setup>
import type { HelpDeskReplyEntry } from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'
import useHelpDeskReplies from '~/composables/admin/useHelpDeskReplies'
import useSettings from '~/composables/useSettings'

// The saved answers of the party's language, which a pick copies into the field of the dialog that holds this select.
interface Props {
  // the dialog is open, the list is read each time it opens, so an edit of the orga shows without a reload
  isOpen: boolean
}

const props = defineProps<Props>()
const $emit = defineEmits<{ pick: [text: string] }>()

const { settings } = useSettings()
const $replies = useHelpDeskReplies()
const replies = ref<HelpDeskReplyEntry[]>([])
const picked = ref<number | null>(null)

// A newer open must not be overwritten by the answer of an older one.
const loading = { latest: 0 }
const load = async () => {
  // The list is behind helpDeskClaim, so a user without it would only get an error toast on every open.
  if (!$replies.isAllowedToRead.value) {
    return
  }
  loading.latest += 1
  const current = loading.latest
  const payload = await $replies.apiList(settings.value.config.language)
  if (current !== loading.latest) {
    return
  }
  replies.value = payload?.replies ?? []
}

watch(
  () => props.isOpen,
  async (isOpen) => {
    if (isOpen) {
      picked.value = null
      await load()
    }
  },
  { immediate: true },
)

const onPick = (id: number | null) => {
  const reply = replies.value.find((entry) => entry.id === id)
  if (reply) {
    $emit('pick', reply.text)
  }
}
</script>
