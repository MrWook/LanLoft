<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="launcher" />
    </VCol>
    <!-- An empty form after a failed load would save an empty list over the stored one, so it is not shown at all. -->
    <VCol v-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="refresh" />
    </VCol>
    <VCol v-else cols="12">
      <LayoutWidgetForm
        :title="$t('pages.launcher.entries')"
        :btn-secondary-show="isAllowedToEdit && isDirty"
        :btn-secondary-text="$t('pages.launcher.discard')"
        :btn-primary-show="isAllowedToEdit"
        :enable-content-actions="true"
        :is-loading="isLoading"
        @primary="save"
        @secondary="discard"
      >
        <VRow>
          <VCol v-if="isChangedMeanwhile" cols="12">
            <VAlert
              type="warning"
              variant="tonal"
              data-testid="launcher-changed"
            >
              {{ $t('pages.launcher.changedMeanwhile') }}
            </VAlert>
          </VCol>
          <VCol v-if="isAllowedToEdit && isDirty" cols="12">
            <VChip
              color="warning"
              variant="tonal"
              size="small"
              data-testid="launcher-unsaved"
            >
              {{ $t('pages.launcher.unsaved') }}
            </VChip>
          </VCol>
          <VCol cols="12">
            <VTextField
              :model-value="address"
              name="launcherAddress"
              :label="$t('pages.launcher.address')"
              readonly
              data-testid="launcher-address"
            >
              <template #append-inner>
                <VBtn
                  :icon="mdiContentCopy"
                  :aria-label="$t('pages.launcher.copyAddress')"
                  :title="$t('pages.launcher.copyAddress')"
                  :disabled="address === ''"
                  variant="text"
                  size="small"
                  @click="copy(address)"
                />
              </template>
            </VTextField>
          </VCol>
          <VCol
            v-for="(row, index) in rows"
            :key="row.id"
            cols="12"
            data-testid="launcher-row"
          >
            <div class="launcher-row">
              <VTextField
                v-model="row.key"
                class="launcher-field"
                :label="$t('pages.launcher.key')"
                :readonly="!row.isNew || !isAllowedToEdit"
                :rules="[keyRule]"
                :maxlength="LAUNCHER_KEY_MAX_LENGTH"
                :hint="describe(row.key)"
                persistent-hint
              />
              <VTextField
                v-model="row.value"
                class="launcher-field"
                :label="$t('pages.launcher.value')"
                :readonly="!isAllowedToEdit"
                :rules="[valueRule]"
                :maxlength="LAUNCHER_VALUE_MAX_LENGTH"
              />
              <div v-if="isAllowedToEdit" class="launcher-actions">
                <VBtn
                  :icon="mdiArrowUp"
                  :aria-label="
                    $t('pages.launcher.moveUp', { key: nameOf(row) })
                  "
                  :disabled="index === 0"
                  data-testid="launcher-move-up"
                  density="compact"
                  variant="plain"
                  @click="move(index, -1)"
                />
                <VBtn
                  :icon="mdiArrowDown"
                  :aria-label="
                    $t('pages.launcher.moveDown', { key: nameOf(row) })
                  "
                  :disabled="index === rows.length - 1"
                  data-testid="launcher-move-down"
                  density="compact"
                  variant="plain"
                  @click="move(index, 1)"
                />
                <!-- The launcher needs the base keys, so they offer no delete. -->
                <VBtn
                  v-if="!isBaseRow(row)"
                  :icon="mdiDelete"
                  :aria-label="
                    $t('pages.launcher.remove', { key: nameOf(row) })
                  "
                  data-testid="launcher-remove"
                  density="compact"
                  variant="plain"
                  color="error"
                  @click="remove(index)"
                />
              </div>
            </div>
          </VCol>
          <VCol cols="12" class="d-flex flex-wrap ga-2">
            <VBtn
              v-if="isAllowedToEdit"
              :prepend-icon="mdiPlus"
              :disabled="rows.length >= LAUNCHER_MAX_ENTRIES"
              variant="tonal"
              data-testid="launcher-add"
              @click="add"
            >
              {{ $t('pages.launcher.add') }}
            </VBtn>
            <VBtn
              :prepend-icon="mdiContentCopy"
              variant="tonal"
              data-testid="launcher-copy-ini"
              @click="copy(formatLauncherIni(stored))"
            >
              {{ $t('pages.launcher.copyIni') }}
            </VBtn>
          </VCol>
        </VRow>
      </LayoutWidgetForm>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import {
  mdiArrowDown,
  mdiArrowUp,
  mdiContentCopy,
  mdiDelete,
  mdiPlus,
} from '@mdi/js'
import {
  type LauncherSetting,
  LAUNCHER_BASE_KEYS,
  LAUNCHER_KEY_MAX_LENGTH,
  LAUNCHER_KEY_PATTERN,
  LAUNCHER_MAX_ENTRIES,
  LAUNCHER_VALUE_MAX_LENGTH,
  LAUNCHER_VALUE_PATTERN,
} from '@repo/shared/src/api/admin/launcherSettings/launcherSettings.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { formatLauncherIni } from '@repo/shared/src/api/admin/launcherSettings/launcherIni'
import LoadFailed from '~/components/common/LoadFailed.vue'
import LayoutWidgetForm from '~/components/layout/Widget/LayoutWidgetForm.vue'
import LayoutWidgetPageHeader from '~/components/layout/Widget/LayoutWidgetPageHeader.vue'
import useLauncherSettings from '~/composables/pages/admin/useLauncherSettings'
import usePermissions from '~/composables/usePermissions'
import useCopy from '~/composables/utils/useCopy'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'

interface Row {
  // A new row has no stored key to identify it by, and the key of a loaded row is read-only, so v-for needs an id of its own.
  id: number
  key: string
  value: string
  isNew: boolean
}

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.system.launcher')),
})

const $launcher = useLauncherSettings()
const $permissions = usePermissions()
const isAllowedToEdit = computed(() =>
  $permissions.checkPermissionByRouteName('launcherSettingsEdit'),
)
const { copy } = useCopy()

const { data: loaded, refresh } = await useAsyncData(
  'launcher-settings',
  async () => {
    return await $launcher.apiList()
  },
)
// A failed reload keeps the list shown, so a hiccup of the network does not empty the form.
// The copy of the launcher.ini reads it too, so it holds what the file serves and no unsaved change.
const stored = useLastLoaded(loaded, [])
const isLoadFailed = useLoadFailed(loaded)

let nextId = 0
const toRows = (list: readonly LauncherSetting[]): Row[] =>
  list.map(({ key, value }) => ({
    id: nextId++,
    key,
    value,
    isNew: false,
  }))
// The form edits a copy, so an unsaved or refused change never shows as stored.
const rows = ref<Row[]>(toRows(stored.value))

const isSameList = (list: readonly Row[], other: readonly LauncherSetting[]) =>
  list.length === other.length &&
  list.every(
    ({ key, value }, index) =>
      key === other.at(index)?.key && value === other.at(index)?.value,
  )
// The form differs from the stored list as soon as a field, the order or the number of rows changed.
const isDirty = computed(() => !isSameList(rows.value, stored.value))

// A later load (after a failed first one, or another admin's save) fills the form while it still shows the list it
// was filled from, so it never overwrites what the admin typed.
watch(stored, (next, previous) => {
  if (isSameList(rows.value, previous)) {
    rows.value = toRows(next)
  }
})

// Set when a save was refused because another admin saved first, until the form is saved or discarded.
const isChangedMeanwhile = ref(false)

const discard = () => {
  rows.value = toRows(stored.value)
  isChangedMeanwhile.value = false
}

onBeforeRouteLeave(
  () =>
    !isDirty.value || window.confirm($i18n.t('pages.launcher.leaveConfirm')),
)
// A reload or a closed tab skips the router, so the browser asks with its own text.
useEventListener('beforeunload', (event: BeforeUnloadEvent) => {
  if (isDirty.value) {
    event.preventDefault()
  }
})

// A refresh while the form has an unsaved change would only be dropped, and the save is refused if the list changed.
useLiveUpdates(LiveUpdateTopic.LAUNCHER_SETTINGS, async () => {
  if (!isDirty.value) {
    await refresh()
  }
})

// The origin is known in the browser only, so the server renders no address that the hydrated page would replace.
const address = ref('')
onMounted(() => {
  address.value = `${window.location.origin}/launcher.ini`
})

// The launcher needs the base keys, so a loaded one can be neither renamed nor deleted.
const isBaseRow = (row: Row) =>
  !row.isNew && LAUNCHER_BASE_KEYS.includes(row.key)

// The buttons of every row would otherwise read the same to a screen reader.
const nameOf = (row: Row) =>
  row.key.trim() || $i18n.t('pages.launcher.newEntry')

const describe = (key: string) => {
  const path = `pages.launcher.keys.${key}`
  return $i18n.te(path) ? $i18n.t(path) : $i18n.t('pages.launcher.ownEntry')
}

// A key and a value are trimmed before the check and the save, as a paste often brings a space along.
const keyRule = (key: string) => {
  const trimmed = key.trim()
  if (!new RegExp(LAUNCHER_KEY_PATTERN).test(trimmed)) {
    return $i18n.t('pages.launcher.invalidKey')
  }
  const count = rows.value.filter((row) => row.key.trim() === trimmed).length
  return count === 1 || $i18n.t('pages.launcher.duplicateKey')
}
const valueRule = (value: string) =>
  new RegExp(LAUNCHER_VALUE_PATTERN).test(value.trim()) ||
  $i18n.t('pages.launcher.invalidValue')

const add = () => {
  rows.value.push({ id: nextId++, key: '', value: '', isNew: true })
}
const remove = (index: number) => {
  rows.value.splice(index, 1)
}
const move = (index: number, step: -1 | 1) => {
  const target = rows.value.at(index + step)
  const row = rows.value.at(index)
  if (!target || !row) {
    return
  }
  rows.value.splice(index, 1)
  rows.value.splice(index + step, 0, row)
}

const isLoading = ref(false)
const save = async () => {
  isLoading.value = true
  // TypeScript doesn't see the callback set a let and would keep it narrowed to false, so the flag sits in an object
  const refusal = { isChanged: false }
  try {
    const response = await $launcher.apiEdit(
      rows.value.map(({ key, value }) => ({
        key: key.trim(),
        value: value.trim(),
      })),
      stored.value,
      (code) => {
        refusal.isChanged = code === 'launcherSettingsChanged'
        // The alert above the rows says why the save was refused, so a toast would only repeat it.
        return refusal.isChanged
      },
    )
    if (refusal.isChanged) {
      // Another save came first: the form keeps what the admin typed and the next save is sent against the current
      // list, so it replaces the other change only after the alert said so. The watch on the stored list leaves the
      // edited rows alone.
      await refresh()
      isChangedMeanwhile.value = true
    }
    if (response) {
      isChangedMeanwhile.value = false
      // The rows come from the answer, as a failed refresh keeps the old list and would revert the form.
      rows.value = toRows(response)
      await refresh()
    }
  } finally {
    isLoading.value = false
  }
}
</script>

<style lang="scss" scoped>
.launcher-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 8px 16px;
}

.launcher-field {
  flex: 1 1 240px;
}

.launcher-actions {
  display: flex;
  align-items: center;
  // Level with the fields, not with their hints, which sit below the input.
  padding-top: 8px;
}
</style>
