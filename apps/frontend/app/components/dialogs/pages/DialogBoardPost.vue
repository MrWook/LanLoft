<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.board.dialog.header')"
    :edit-title="$t('pages.board.dialog.editHeader')"
    :is-edit="isEdit"
    @save="onSave"
    @edit="onEdit"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VSelect
            v-model="model.kind"
            name="kind"
            :label="$t('pages.board.dialog.kind')"
            :items="kindItems"
            :rules="[ruleRequire]"
            :disabled="isLent"
            :hint="isLent ? $t('pages.board.dialog.kindLocked') : undefined"
            :persistent-hint="isLent"
            data-testid="board-dialog-kind"
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.title"
            name="title"
            :label="$t('pages.board.dialog.title')"
            :counter="BOARD_TITLE_MAX_LENGTH"
            :maxlength="BOARD_TITLE_MAX_LENGTH"
            :rules="[ruleRequireText]"
            data-testid="board-dialog-title"
          />
        </VCol>
        <VCol cols="12">
          <VTextarea
            v-model="model.body"
            name="body"
            :label="$t('pages.board.dialog.body')"
            :counter="BOARD_BODY_MAX_LENGTH"
            :maxlength="BOARD_BODY_MAX_LENGTH"
            rows="3"
            auto-grow
            data-testid="board-dialog-body"
          />
        </VCol>
        <VCol v-if="isEdit" cols="12">
          <VSwitch
            v-model="model.resolved"
            name="resolved"
            color="primary"
            :label="$t('pages.board.dialog.resolved')"
            :disabled="isLent"
            :hint="isLent ? $t('pages.board.dialog.resolvedLocked') : undefined"
            :persistent-hint="isLent"
            data-testid="board-dialog-resolved"
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useFormRules from '~/composables/utils/useFormRules'
import { BOARD_KIND_LIST } from '~/utils/boardKinds'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useFillOnOpen from '~/composables/utils/useFillOnOpen'
import useBoard from '~/composables/pages/general/useBoard'
import type { BoardPostEntry } from '@repo/shared/src/api/general/board/listBoard.schema'
import {
  BOARD_BODY_MAX_LENGTH,
  BOARD_TITLE_MAX_LENGTH,
  type BoardPostKind,
} from '@repo/shared/src/api/general/board/boardFields.schema'

const { ruleRequire } = useFormRules()

interface Props {
  modelValue: boolean
  data?: BoardPostEntry
}

interface BoardForm {
  // null until picked: a preset kind went along unchanged with posts of every other kind
  kind: BoardPostKind | null
  title: string
  body: string
  resolved: boolean
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()

const isEdit = computed(() => Boolean(props.data))
// the backend refuses to resolve a post or change its kind while somebody borrowed it, so the thing has to come back
// first
const isLent = computed(() => props.data?.borrower != null)

const kindItems = computed(() =>
  BOARD_KIND_LIST.map((kind) => ({
    value: kind,
    title: $i18n.t(`pages.board.kinds.${kind}`),
  })),
)

const createEmptyForm = (): BoardForm => ({
  kind: null,
  title: '',
  body: '',
  resolved: false,
})
const model = ref<BoardForm>(createEmptyForm())

// the server refuses titles of only spaces as well
const ruleRequireText = (value: string) => ruleRequire(value.trim())

const dialogClose = () => {
  isDialogOpen.value = false
}

const $board = useBoard()
const onSave = async () => {
  // the rule keeps an empty kind from getting here
  const { kind } = model.value
  if (kind === null) {
    return
  }
  const success = await $board.create({
    kind,
    title: model.value.title.trim(),
    body: model.value.body.trim(),
  })
  if (success) {
    $emit('save')
    model.value = createEmptyForm()
    dialogClose()
  }
}

useFillOnOpen(props, (post) => {
  model.value = post
    ? {
        kind: post.kind,
        title: post.title,
        body: post.body ?? '',
        resolved: post.resolvedAt !== null,
      }
    : createEmptyForm()
})

const onEdit = async () => {
  const { data } = props
  const { kind } = model.value
  if (!data || kind === null) {
    return
  }
  const success = await $board.update(data.id, {
    kind,
    title: model.value.title.trim(),
    body: model.value.body.trim(),
    resolved: model.value.resolved,
  })
  if (success) {
    $emit('edit')
    dialogClose()
  }
}
</script>
