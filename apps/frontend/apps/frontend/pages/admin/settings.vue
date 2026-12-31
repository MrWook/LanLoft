<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="settings" />
    </VCol>
    <VCol cols="12">
      <LayoutWidgetForm
        :title="$t(`pages.settings.general`)"
        :btn-secondary-show="false"
        :enable-content-actions="true"
        :is-loading="isLoading"
        @primary="save"
      >
        <VRow>
          <!-- side by side on wide screens, a single date needs no full width -->
          <VCol cols="12" md="6">
            <VTextField
              v-model="lanPartyStart"
              name="lanPartyStart"
              :label="$t('pages.settings.lanPartyStart')"
              type="date"
            />
          </VCol>
          <VCol cols="12" md="6">
            <VTextField
              v-model="lanPartyEnd"
              name="lanPartyEnd"
              :label="$t('pages.settings.lanPartyEnd')"
              :rules="[ruleRequire]"
              type="date"
            />
          </VCol>
          <VCol cols="12" md="6">
            <VSelect
              v-model="settings.config.language"
              name="language"
              :label="$t('pages.settings.language')"
              :rules="[ruleRequire]"
              :items="languages"
            />
          </VCol>
          <VCol cols="12" md="6">
            <VTextField
              v-model="settings.config.name"
              name="name"
              :label="$t('pages.settings.name')"
              :rules="[ruleRequire]"
              :counter="PARTY_NAME_MAX_LENGTH"
              :maxlength="PARTY_NAME_MAX_LENGTH"
            />
          </VCol>
          <VCol cols="12">
            <VAutocomplete
              v-model="settings.config.timeZone"
              name="timeZone"
              :label="$t('pages.settings.timeZone')"
              :hint="$t('pages.settings.timeZoneHint')"
              :rules="[ruleRequire]"
              :items="timeZones"
              persistent-hint
            />
          </VCol>
          <VCol cols="12">
            <VTextField
              v-model="settings.config.livestreamUrl"
              name="livestreamUrl"
              :label="$t('pages.settings.livestreamUrl')"
              :hint="$t('pages.settings.livestreamUrlHint')"
              persistent-hint
            />
          </VCol>
          <VCol cols="12" md="6">
            <VSwitch
              v-model="settings.config.selfRegistration"
              name="selfRegistration"
              color="primary"
              :label="$t('pages.settings.selfRegistration')"
              :hint="$t('pages.settings.selfRegistrationHint')"
              persistent-hint
            />
          </VCol>
          <VCol cols="12" md="6">
            <VSwitch
              v-model="settings.config.selfRegistrationApproval"
              name="selfRegistrationApproval"
              color="primary"
              :label="$t('pages.settings.selfRegistrationApproval')"
              :hint="$t('pages.settings.selfRegistrationApprovalHint')"
              :disabled="!settings.config.selfRegistration"
              persistent-hint
            />
          </VCol>
          <VCol cols="12" md="8">
            <VSelect
              v-model="settings.config.screenPanels"
              name="screenPanels"
              :label="$t('pages.settings.screenPanels')"
              :hint="$t('pages.settings.screenPanelsHint')"
              :items="screenPanelItems"
              :rules="[screenPanelsRule]"
              multiple
              chips
              persistent-hint
            />
          </VCol>
          <VCol cols="12" md="4">
            <VTextField
              v-model.number="settings.config.screenInterval"
              name="screenInterval"
              :label="$t('pages.settings.screenInterval')"
              :hint="$t('pages.settings.screenIntervalHint')"
              :rules="[screenIntervalRule]"
              type="number"
              min="5"
              max="300"
              persistent-hint
            />
          </VCol>
          <VCol cols="12">
            <!-- a plain link: the page is public and uses its own layout, so a full page load is right -->
            <VBtn
              href="/screen"
              target="_blank"
              :prepend-icon="mdiMonitor"
              variant="tonal"
            >
              {{ $t('pages.settings.openScreen') }}
            </VBtn>
            <!-- navigator.wakeLock needs a secure context, see useWakeLock -->
            <p class="text-caption text-medium-emphasis mt-2">
              {{ $t('pages.settings.openScreenHint') }}
            </p>
          </VCol>
          <TreeMenu v-model="selectedMenuEntries" />
        </VRow>
      </LayoutWidgetForm>
    </VCol>
    <!-- not a setting, so it is not part of the form and its save button -->
    <VCol cols="12">
      <LayoutWidget
        :title="$t('pages.settings.exportDatabaseHeader')"
        :enable-content-actions="true"
        data-testid="settings-export-database"
      >
        <template #widget-content>
          {{ $t('pages.settings.exportDatabaseDescription') }}
        </template>
        <template #widget-content-action>
          <VSpacer />
          <VBtn
            :prepend-icon="mdiDownload"
            :loading="isExportLoading"
            @click="exportDatabase"
          >
            {{ $t('pages.settings.exportDatabase') }}
          </VBtn>
        </template>
      </LayoutWidget>
    </VCol>
    <!-- not a setting either: it empties the data of the party and starts the next one -->
    <VCol v-if="canArchive" cols="12">
      <LayoutWidget
        :title="$t('pages.settings.archivePartyHeader')"
        :enable-content-actions="true"
        data-testid="settings-archive-party"
      >
        <template #widget-content>
          {{ $t('pages.settings.archivePartyDescription') }}
        </template>
        <template #widget-content-action>
          <VSpacer />
          <VBtn
            color="error"
            :prepend-icon="mdiArchive"
            @click="isArchiveDialogOpen = true"
          >
            {{ $t('pages.settings.archiveParty') }}
          </VBtn>
        </template>
      </LayoutWidget>
    </VCol>
    <!-- it changes party data, so it sits next to the archive that removes it -->
    <VCol v-if="canSimulate" cols="12">
      <SimulationCard />
    </VCol>
    <DialogArchiveParty v-if="canArchive" v-model="isArchiveDialogOpen" />
  </VRow>
</template>

<script lang="ts" setup>
import { mdiArchive, mdiDownload, mdiMonitor } from '@mdi/js'
import { useI18n } from 'vue-i18n'
import { format } from 'date-fns'
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import LayoutWidgetForm from '~/components/layout/Widget/LayoutWidgetForm.vue'
import LayoutWidgetPageHeader from '~/components/layout/Widget/LayoutWidgetPageHeader.vue'
import { ruleRequire } from '~/utils/formRules'
import { Language } from '~/types'
import useDatabaseExport from '~/composables/admin/useDatabaseExport'
import DialogArchiveParty from '~/components/pages/admin/settings/DialogArchiveParty.vue'
import useSettings from '~/composables/useSettings'
import usePermissions from '~/composables/usePermissions'
import type { MenuRoutes } from '~/composables/useSettings'
import useApiCall from '~/composables/utils/useApiCall'
import { SCREEN_PANELS } from '~/composables/pages/general/useScreenRotation'
import SimulationCard from '~/components/pages/admin/settings/SimulationCard.vue'
import TreeMenu from '~/components/pages/admin/settings/TreeMenu.vue'
import { PARTY_NAME_MAX_LENGTH } from '@repo/shared/src/api/admin/parties/archiveParty.schema'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.system.settings'),
})

const { settings } = useSettings()

// The settings and the archive are separate permissions, so an admin of the settings may not be allowed to archive.
const { checkPermissionByRouteName } = usePermissions()
const canArchive = computed(() => checkPermissionByRouteName('partiesArchive'))
// the card asks for the status, which the backend refuses without the permission
const canSimulate = computed(() =>
  checkPermissionByRouteName('simulationStatus'),
)

// every language in its own name, as language pickers usually show them
const languages = Object.values(Language).map((language) => ({
  title:
    new Intl.DisplayNames([language], { type: 'language' }).of(language) ??
    language,
  value: language,
}))

// the zones the browser knows, the server checks the chosen one against its own
const timeZones = Intl.supportedValuesOf('timeZone')

// the select keeps the order the panels were clicked in, which is the order the screen rotates in
const screenPanelItems = SCREEN_PANELS.map((panel) => ({
  title: $i18n.t(`pages.settings.screenPanel.${panel}`),
  value: panel,
}))

// The big screen with no panel would show nothing but its idle heading, so the selection keeps at least one.
const screenPanelsRule = (value: unknown[]) =>
  value.length > 0 || $i18n.t('pages.settings.screenPanelsRequired')

const screenIntervalRule = (value: unknown) =>
  (Number.isInteger(value) && Number(value) >= 5 && Number(value) <= 300) ||
  $i18n.t('pages.settings.screenIntervalRange')

const lanPartyStart = ref()
const lanPartyEnd = ref()
const selectedMenuEntries = ref<string[]>([])

watch(
  () => settings.value.config.lanPartyStart,
  (newValue) => {
    lanPartyStart.value = format(newValue ?? new Date(), 'yyyy-MM-dd')
  },
  { immediate: true },
)

watch(lanPartyStart, (newValue) => {
  settings.value.config.lanPartyStart = new Date(newValue)
})

watch(
  () => settings.value.config.lanPartyEnd,
  (newValue) => {
    lanPartyEnd.value = format(newValue ?? new Date(), 'yyyy-MM-dd')
  },
  { immediate: true },
)

watch(lanPartyEnd, (newValue) => {
  settings.value.config.lanPartyEnd = new Date(newValue)
})
const { exportDatabase, isLoading: isExportLoading } = useDatabaseExport()
const isArchiveDialogOpen = ref(false)

const hasActiveChildren = (
  menuSettings: string[],
  routes: MenuRoutes[] = [],
): boolean => {
  return routes.some((entry) => {
    if (entry.children) {
      return (
        hasActiveChildren(menuSettings, entry.children) ||
        menuSettings.includes(entry.key)
      )
    }
    return menuSettings.includes(entry.key)
  })
}
const activeEntriesWithChildren = (
  menuSettings: string[],
  routes: MenuRoutes[] = [],
) => {
  const newMenuSettings: number[] = []
  routes.forEach((entry) => {
    const isActive = menuSettings.includes(entry.key)

    if (!entry.children) {
      if (isActive) {
        newMenuSettings.push(entry.id)
      }
      return
    }

    if (!isActive && hasActiveChildren(menuSettings, entry.children)) {
      newMenuSettings.push(entry.id)
    }
    newMenuSettings.push(
      ...activeEntriesWithChildren(menuSettings, entry.children),
    )
  })

  return newMenuSettings
}

const isLoading = ref(false)
const save = async () => {
  isLoading.value = true
  await useApiCall<Blob>('/admin/settings', {
    method: 'put',
    body: {
      settings: {
        lanPartyStart: settings.value.config.lanPartyStart,
        lanPartyEnd: settings.value.config.lanPartyEnd,
        language: settings.value.config.language,
        name: settings.value.config.name,
        livestreamUrl: settings.value.config.livestreamUrl,
        timeZone: settings.value.config.timeZone,
        selfRegistration: String(settings.value.config.selfRegistration),
        selfRegistrationApproval: String(
          settings.value.config.selfRegistrationApproval,
        ),
        screenPanels: settings.value.config.screenPanels.join(','),
        screenInterval: String(settings.value.config.screenInterval),
      },
      menu: activeEntriesWithChildren(
        selectedMenuEntries.value,
        settings.value.menu,
      ),
    },
  })

  isLoading.value = false
}
</script>
