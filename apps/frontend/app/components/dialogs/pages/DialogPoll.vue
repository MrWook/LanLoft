<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.poll.dialog.header')"
    :edit-title="$t('pages.poll.dialog.editHeader')"
    :is-edit="isEdit"
    @save="onSave"
    @edit="onEdit"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.title"
            name="title"
            :label="$t('pages.poll.dialog.title')"
            :counter="POLL_TITLE_MAX_LENGTH"
            :maxlength="POLL_TITLE_MAX_LENGTH"
            :rules="[ruleRequireText]"
            data-testid="poll-dialog-title"
          />
        </VCol>
        <VCol cols="12">
          <VTextarea
            v-model="model.description"
            name="description"
            :label="$t('pages.poll.dialog.description')"
            :counter="POLL_DESCRIPTION_MAX_LENGTH"
            :maxlength="POLL_DESCRIPTION_MAX_LENGTH"
            rows="2"
            auto-grow
            data-testid="poll-dialog-description"
          />
        </VCol>
        <VCol cols="12" sm="6">
          <!-- the native picker, a poll can end on any day, not only on one of the LAN party -->
          <VTextField
            v-model="model.expires"
            name="expires"
            type="datetime-local"
            :label="$t('pages.poll.dialog.expires')"
            :rules="expiresRules"
            data-testid="poll-dialog-expires"
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VSwitch
            v-model="model.multiSelect"
            name="multiSelect"
            color="primary"
            :label="$t('pages.poll.dialog.multiSelect')"
            :disabled="isMultiSelectLocked"
            :hint="
              isMultiSelectLocked
                ? $t('pages.poll.dialog.multiSelectLocked')
                : undefined
            "
            :persistent-hint="isMultiSelectLocked"
            data-testid="poll-dialog-multi-select"
          />
        </VCol>
      </VRow>

      <fieldset class="poll-dialog__items">
        <legend class="text-subtitle-1">
          {{ $t('pages.poll.dialog.items') }}
        </legend>
        <p
          class="text-caption text-medium-emphasis mb-2"
          data-testid="poll-dialog-item-limits"
        >
          {{
            $t('pages.poll.dialog.itemLimits', {
              min: POLL_MIN_ITEMS,
              max: POLL_MAX_ITEMS,
            })
          }}
        </p>
        <VTextField
          v-for="(item, index) in model.items"
          :key="item.key"
          v-model="item.name"
          :name="`item${item.key}`"
          :label="$t('pages.poll.dialog.item', { number: index + 1 })"
          :maxlength="POLL_ITEM_NAME_MAX_LENGTH"
          :rules="[ruleRequireText]"
          data-testid="poll-dialog-item"
        >
          <template #append>
            <VBtn
              :icon="mdiClose"
              :aria-label="$t('pages.poll.dialog.removeItem')"
              :disabled="model.items.length <= POLL_MIN_ITEMS"
              density="compact"
              variant="plain"
              data-testid="poll-dialog-remove-item"
              @click="removeItem(index)"
            />
          </template>
        </VTextField>
        <VBtn
          :prepend-icon="mdiPlus"
          :disabled="model.items.length >= POLL_MAX_ITEMS"
          variant="text"
          data-testid="poll-dialog-add-item"
          @click="addItem"
        >
          {{ $t('pages.poll.dialog.addItem') }}
        </VBtn>
        <VAlert
          v-if="removedVotedNames.length"
          type="warning"
          variant="tonal"
          density="compact"
          class="mt-2"
          data-testid="poll-dialog-removed-votes"
        >
          {{
            $t('pages.poll.dialog.removedVotes', {
              names: removedVotedNames.join(', '),
            })
          }}
        </VAlert>
      </fieldset>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import { mdiClose, mdiPlus } from '@mdi/js'
import { addHours, format } from 'date-fns'
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useFormRules from '~/composables/utils/useFormRules'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import usePolls from '~/composables/pages/general/usePolls'
import type { PollEntry } from '@repo/shared/src/api/general/poll/listPolls.schema'
import {
  POLL_DESCRIPTION_MAX_LENGTH,
  POLL_ITEM_NAME_MAX_LENGTH,
  POLL_MAX_ITEMS,
  POLL_MIN_ITEMS,
  POLL_TITLE_MAX_LENGTH,
} from '@repo/shared/src/api/general/poll/pollFields.schema'

const { ruleMinDate, ruleRequire } = useFormRules()

interface Props {
  modelValue: boolean
  data?: PollEntry
}

interface PollFormItem {
  // keeps the fields in place while items are removed, new items have no id yet
  key: number
  id?: number
  name: string
}

interface PollForm {
  title: string
  description: string
  // the local time of the datetime-local field, e.g. "2019-11-22T15:00"
  expires: string
  multiSelect: boolean
  items: PollFormItem[]
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)

const isEdit = computed(() => {
  return Boolean(props.data)
})
// the votes of a multiple choice poll would not fit a single choice one and the other way around
const isMultiSelectLocked = computed(() => {
  return (props.data?.voters ?? 0) > 0
})

const toLocalDateTime = (date: Date) => format(date, "yyyy-MM-dd'T'HH:mm")

let nextKey = 0
const createItem = (name = '', id?: number): PollFormItem => {
  nextKey += 1
  return { key: nextKey, name, ...(id !== undefined && { id }) }
}

const createEmptyForm = (): PollForm => ({
  title: '',
  description: '',
  expires: toLocalDateTime(addHours(new Date(), 1)),
  multiSelect: false,
  items: Array.from({ length: POLL_MIN_ITEMS }, () => createItem()),
})

const model = ref<PollForm>(createEmptyForm())

const resetForm = () => {
  model.value = createEmptyForm()
}

// the default end is set when the form is reset, an hour later it may have passed while the page stayed open
watch(isDialogOpen, (isOpen) => {
  if (isOpen && !isEdit.value && new Date(model.value.expires) <= new Date()) {
    model.value.expires = createEmptyForm().expires
  }
})

// the server refuses names of only spaces as well
const ruleRequireText = (value: string) => ruleRequire(value.trim())
// a new poll ends in the future, an edited one may have ended already
const expiresRules = computed(() => {
  if (isEdit.value) {
    return [ruleRequire]
  }
  return [ruleRequire, (value: string) => ruleMinDate(new Date())(value)]
})

const addItem = () => {
  model.value.items.push(createItem())
}
const removeItem = (index: number) => {
  model.value.items.splice(index, 1)
}

// The votes of a removed item go with it (the database cascades), so the dialog says so before the save. The counts
// stay hidden from an editor who has not voted on an open poll, then any vote of the poll may be one for the item.
const removedVotedNames = computed(() => {
  const { data } = props
  if (!data || data.voters === 0) {
    return []
  }
  const keptIds = new Set(model.value.items.map(({ id }) => id))
  return data.items
    .filter(({ id, votes }) => !keptIds.has(id) && (votes ?? 1) > 0)
    .map(({ name }) => name)
})

const toBody = () => ({
  title: model.value.title.trim(),
  description: model.value.description.trim(),
  expires: new Date(model.value.expires).toISOString(),
  multiSelect: model.value.multiSelect,
})

const dialogClose = () => {
  isDialogOpen.value = false
}

const $polls = usePolls()
// add
const onSave = async () => {
  const response = await $polls.apiCreate({
    ...toBody(),
    items: model.value.items.map((item) => item.name.trim()),
  })
  if (response) {
    $emit('save', { id: response.id })
    resetForm()
    dialogClose()
  }
}

// Edit
watch(
  () => props.data,
  (newModelData) => {
    if (newModelData) {
      model.value = {
        title: newModelData.title,
        description: newModelData.description,
        expires: toLocalDateTime(new Date(newModelData.expires)),
        multiSelect: newModelData.multiSelect,
        items: newModelData.items.map((item) => createItem(item.name, item.id)),
      }
    } else {
      resetForm()
    }
  },
  { immediate: true },
)

const onEdit = async () => {
  const { data } = props
  if (!data) {
    return
  }
  const success = await $polls.apiUpdate(data.id, {
    ...toBody(),
    items: model.value.items.map((item) => ({
      ...(item.id !== undefined && { id: item.id }),
      name: item.name.trim(),
    })),
  })
  if (success) {
    $emit('edit', { id: data.id })
    resetForm()
    dialogClose()
  }
}
</script>

<style lang="scss" scoped>
.poll-dialog__items {
  border: 0;
  padding: 0;
  margin-top: 8px;
  min-width: 0;
}
</style>
