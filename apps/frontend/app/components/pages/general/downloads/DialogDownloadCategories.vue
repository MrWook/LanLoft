<template>
  <!-- Each change is saved on its own, so the dialog has nothing to confirm and only closes. -->
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('pages.downloads.categories.header')"
    :btn-primary-show="false"
    :btn-secondary-text="$t('form.close')"
    :max-width="640"
  >
    <p class="text-medium-emphasis mb-3">
      {{ $t('pages.downloads.categories.hint') }}
    </p>
    <ul class="download-categories">
      <li
        v-for="(category, index) in categories"
        :key="category.id"
        class="d-flex align-center"
        data-testid="download-category"
      >
        <form
          v-if="editingId === category.id"
          class="d-flex align-center flex-grow-1 ga-2"
          @submit.prevent="onRename(category)"
        >
          <VTextField
            v-model="editName"
            :label="$t('pages.downloads.categories.rename')"
            :maxlength="DOWNLOAD_CATEGORY_NAME_MAX_LENGTH"
            density="compact"
            hide-details
            autofocus
          />
          <VBtn
            type="submit"
            color="primary"
            :disabled="isBusy || editName.trim() === ''"
          >
            {{ $t('form.submit') }}
          </VBtn>
          <VBtn variant="text" @click="editingId = null">
            {{ $t('form.cancel') }}
          </VBtn>
        </form>
        <template v-else>
          <span class="download-category__name flex-grow-1">
            {{ category.name }}
          </span>
          <VBtn
            :icon="mdiArrowUp"
            :aria-label="$t('pages.downloads.categories.moveUp')"
            :disabled="isBusy || index === 0"
            data-testid="download-category-move-up"
            density="compact"
            variant="plain"
            @click="onMove(category, -1)"
          />
          <VBtn
            :icon="mdiArrowDown"
            :aria-label="$t('pages.downloads.categories.moveDown')"
            :disabled="isBusy || index === categories.length - 1"
            data-testid="download-category-move-down"
            density="compact"
            variant="plain"
            @click="onMove(category, 1)"
          />
          <ButtonEdit :label="category.name" @click="startRename(category)" />
          <ButtonDelete :label="category.name" @click="onDelete(category)" />
        </template>
      </li>
    </ul>
    <form class="d-flex align-center ga-2 mt-4" @submit.prevent="onAdd">
      <VTextField
        v-model="newName"
        :label="$t('pages.downloads.categories.name')"
        :maxlength="DOWNLOAD_CATEGORY_NAME_MAX_LENGTH"
        density="compact"
        hide-details
      />
      <VBtn
        type="submit"
        color="primary"
        :prepend-icon="mdiPlus"
        :disabled="isBusy || newName.trim() === ''"
      >
        {{ $t('pages.downloads.categories.add') }}
      </VBtn>
    </form>
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.name"
      :text="$t('pages.downloads.categories.removeText')"
      @confirm="onConfirmRemove"
    />
  </DialogWrapper>
</template>

<script lang="ts" setup>
import { mdiArrowDown, mdiArrowUp, mdiPlus } from '@mdi/js'
import {
  DOWNLOAD_CATEGORY_NAME_MAX_LENGTH,
  type DownloadCategory,
} from '@repo/shared/src/api/admin/downloadCategories/downloadCategories.schema'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import useDownloadCategories from '~/composables/pages/general/useDownloadCategories'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useModelWrapper from '~/composables/utils/useModelWrapper'

interface Props {
  modelValue: boolean
  // The page loads the categories in their order, so the dialog lists them as they come.
  categories: readonly DownloadCategory[]
  // A change reloads the page's categories and downloads, since a rename shows in both. It is a prop rather than an
  // event, so the dialog can wait until the page holds the new list.
  onChanged: () => Promise<unknown>
}

const props = defineProps<Props>()
defineEmits<{
  'update:modelValue': [isOpen: boolean]
}>()
const isDialogOpen = useModelWrapper<boolean>(props)
const $categories = useDownloadCategories()

// One request at a time, and busy until the page reloaded, so a second click cannot send a list made from the order
// before the first change.
const isBusy = ref(false)
const run = async (request: () => Promise<unknown>) => {
  isBusy.value = true
  try {
    const answer = await request()
    if (answer) {
      await props.onChanged()
    }
    return Boolean(answer)
  } finally {
    isBusy.value = false
  }
}

const newName = ref('')
const onAdd = async () => {
  const name = newName.value.trim()
  if (name === '') {
    return
  }
  const isAdded = await run(() => $categories.apiCreate(name))
  if (isAdded) {
    newName.value = ''
  }
}

const editingId = ref<number | null>(null)
const editName = ref('')
const startRename = (category: DownloadCategory) => {
  editingId.value = category.id
  editName.value = category.name
}
const onRename = async (category: DownloadCategory) => {
  const name = editName.value.trim()
  if (name === '') {
    return
  }
  const isRenamed = await run(() => $categories.apiEdit(category.id, name))
  if (isRenamed) {
    editingId.value = null
  }
}

const onMove = async (category: DownloadCategory, step: -1 | 1) => {
  const ids = props.categories.map(({ id }) => id)
  const from = ids.indexOf(category.id)
  const to = from + step
  const other = ids.at(to)
  if (from === -1 || to < 0 || other === undefined) {
    return
  }
  ids[to] = category.id
  ids[from] = other
  await run(() => $categories.apiOrder(ids))
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<DownloadCategory>()
const onConfirmRemove = async (category: DownloadCategory) => {
  await run(() => $categories.apiRemove(category.id))
}
</script>

<style lang="scss" scoped>
.download-categories {
  list-style: none;
  padding: 0;
}

.download-category__name {
  // a long name breaks instead of pushing the buttons out of the dialog
  overflow-wrap: anywhere;
}
</style>
