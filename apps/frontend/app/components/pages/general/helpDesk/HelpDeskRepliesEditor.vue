<template>
  <VRow>
    <VCol cols="12">
      <p class="text-medium-emphasis mb-3">
        {{ $t('pages.helpDeskReplies.hint') }}
      </p>
      <!-- The close dialog offers the list of the party's language, so each language keeps its own list and order. -->
      <VTabs
        v-model="language"
        density="comfortable"
        data-testid="help-desk-replies-languages"
      >
        <VTab
          v-for="entry in LANGUAGES"
          :key="entry"
          :value="entry"
          :data-testid="`help-desk-replies-language-${entry}`"
        >
          {{ $t(`pages.helpDeskReplies.languages.${entry}`) }}
        </VTab>
      </VTabs>
    </VCol>
    <VCol v-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="load" />
    </VCol>
    <VCol v-else-if="replies.length" cols="12">
      <LayoutWidgetList :items="replies" item-key="id">
        <template #default="{ item: reply, index }">
          <div class="d-flex align-center" data-testid="help-desk-reply">
            <div class="flex-grow-1 help-desk-reply__body">
              <p class="font-weight-medium mb-1">{{ reply.title }}</p>
              <p class="help-desk-reply__text mb-0">{{ reply.text }}</p>
            </div>
            <template v-if="$replies.isAllowedToManage.value">
              <VBtn
                :icon="mdiArrowUp"
                :aria-label="$t('pages.helpDeskReplies.moveUp')"
                :disabled="isMoving || index === 0"
                data-testid="help-desk-reply-move-up"
                density="compact"
                variant="plain"
                @click.stop="onMove(reply, -1)"
              />
              <VBtn
                :icon="mdiArrowDown"
                :aria-label="$t('pages.helpDeskReplies.moveDown')"
                :disabled="isMoving || index === replies.length - 1"
                data-testid="help-desk-reply-move-down"
                density="compact"
                variant="plain"
                @click.stop="onMove(reply, 1)"
              />
              <ButtonEdit
                :label="reply.title"
                class="mx-2"
                @click.stop="openEdit(reply)"
              />
              <ButtonDelete
                :label="reply.title"
                class="mx-2"
                @click.stop="onDelete(reply)"
              />
            </template>
          </div>
        </template>
      </LayoutWidgetList>
    </VCol>
    <VCol v-else-if="isLoaded" cols="12">
      <p class="text-medium-emphasis" data-testid="help-desk-replies-empty">
        {{ $t('pages.helpDeskReplies.empty') }}
      </p>
    </VCol>
    <VCol v-if="$replies.isAllowedToManage.value" cols="12">
      <VBtn
        :prepend-icon="mdiPlus"
        color="primary"
        data-testid="help-desk-reply-add"
        @click="openAdd"
      >
        {{ $t('pages.helpDeskReplies.add') }}
      </VBtn>
    </VCol>
    <DialogHelpDeskReply
      v-if="$replies.isAllowedToManage.value"
      v-model="isDialogEditAddOpen"
      :data="editData"
      :language="language"
      @save="load"
      @edit="load"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.title"
      @confirm="onConfirmRemove"
    />
  </VRow>
</template>

<script lang="ts" setup>
import { mdiArrowDown, mdiArrowUp, mdiPlus } from '@mdi/js'
import { LANGUAGES, type Language } from '@repo/shared/src/api/language.schema'
import type { HelpDeskReplyEntry } from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'
import LoadFailed from '~/components/common/LoadFailed.vue'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogHelpDeskReply from '~/components/dialogs/pages/DialogHelpDeskReply.vue'
import LayoutWidgetList from '~/components/layout/Widget/LayoutWidgetList.vue'
import useHelpDeskReplies from '~/composables/admin/useHelpDeskReplies'
import useSettings from '~/composables/useSettings'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import useNewestRequest from '~/composables/utils/useNewestRequest'

const $replies = useHelpDeskReplies()
const { settings } = useSettings()

// The editor starts on the party's language, the one the close dialog offers.
const language = ref<Language>(settings.value.config.language)
const replies = ref<HelpDeskReplyEntry[]>([])
const isLoaded = ref(false)
const isLoadFailed = ref(false)

// A switch of the language while a list is on its way must not show the older answer under the new tab.
const newestRequest = useNewestRequest()
const load = async () => {
  const requested = language.value
  const payload = await newestRequest(() => $replies.apiList(requested))
  if (payload === undefined) {
    return
  }
  isLoadFailed.value = payload === null
  if (payload) {
    replies.value = payload.replies
    isLoaded.value = true
  }
}
watch(language, () => {
  replies.value = []
  isLoaded.value = false
  isLoadFailed.value = false
})
watch(language, load, { immediate: true })

const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<HelpDeskReplyEntry>()

// Moving sends every saved answer of the language in the new order. The buttons wait for the answer, so a second click
// can't send a list that was made from the old order.
const isMoving = ref(false)
const onMove = async (reply: HelpDeskReplyEntry, step: -1 | 1) => {
  const ids = replies.value.map(({ id }) => id)
  const from = ids.indexOf(reply.id)
  const to = from + step
  const other = ids.at(to)
  if (from === -1 || to < 0 || other === undefined) {
    return
  }
  ids[to] = reply.id
  ids[from] = other
  isMoving.value = true
  try {
    const isOrdered = await $replies.apiOrder(language.value, ids)
    if (isOrdered) {
      await load()
    }
  } finally {
    isMoving.value = false
  }
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<HelpDeskReplyEntry>()
const onConfirmRemove = async (reply: HelpDeskReplyEntry) => {
  const isRemoved = await $replies.apiRemove(reply.id)
  if (isRemoved) {
    await load()
  }
}
</script>

<style lang="scss" scoped>
.help-desk-reply__body {
  min-width: 0;
}

.help-desk-reply__text {
  // keeps the line breaks of the text and breaks long words instead of widening the list
  overflow-wrap: anywhere;
  white-space: pre-line;
}
</style>
