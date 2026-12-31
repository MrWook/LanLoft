<template>
  <LayoutWidgetForm
    :title="$t(`pages.settings.header`)"
    :btn-secondary-show="false"
    :enable-content-actions="true"
    :is-loading="isLoading || isExportLoading"
    @primary="save"
  >
    <VRow>
      <VCol cols="12">
        <VBtn
          rounded
          class="button-icon"
          x-large
          :loading="isExportLoading"
          @click="exportDatabase"
        >
          <span class="mr-3">
            {{ $t('pages.settings.exportDatabase') }}
          </span>
          <v-icon>mdi-download</v-icon>
        </VBtn>
      </VCol>
      <VCol cols="12">
        <VTextField
          v-model="lanPartyStart"
          name="lanPartyStart"
          :label="$t('pages.settings.lanPartyStart')"
          type="date"
        />
      </VCol>
      <VCol cols="12">
        <VTextField
          v-model="lanPartyEnd"
          name="lanPartyEnd"
          :label="$t('pages.settings.lanPartyEnd')"
          :rules="[ruleRequire]"
          type="date"
        />
      </VCol>
      <VCol cols="12">
        <VSelect
          v-model="settings.config.language"
          name="language"
          :label="$t('pages.settings.language')"
          :rules="[ruleRequire]"
          :items="languages"
        />
      </VCol>
      <VCol cols="12">
        <VTextField
          v-model="settings.config.name"
          name="name"
          :label="$t('pages.settings.name')"
          :rules="[ruleRequire]"
        />
      </VCol>
      <TreeMenu v-model="selectedMenuEntries" />
    </VRow>
  </LayoutWidgetForm>
</template>

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import { format } from 'date-fns'
import LayoutWidgetForm from '~/components/layout/Widget/LayoutWidgetForm.vue'
import { ruleRequire } from '~/utils/formRules'
import { Language } from '~/types'
import download from '~/utils/download'
import useSettings from '@lan-loft/frontend/apps/frontend/composables/useSettings'
import type { MenuRoutes } from '@lan-loft/frontend/apps/frontend/composables/useSettings'
import useApiCall from '~/composables/utils/useApiCall'
import TreeMenu from '~/components/pages/admin/settings/TreeMenu.vue'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.admin.settings'),
})

const { settings } = useSettings()

const languages = Object.values(Language)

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
const isExportLoading = ref(false)
const exportDatabase = async () => {
  isExportLoading.value = true
  const file = await useApiCall<Blob>('/admin/settings/exportDatabase', {
    method: 'get',
    responseType: 'blob',
  })
  if (file) {
    download(file, 'dump.sql')
  }

  isExportLoading.value = false
}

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
