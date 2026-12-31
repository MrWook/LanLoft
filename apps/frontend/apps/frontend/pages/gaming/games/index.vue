<template>
  <VRow class="template-list">
    <VCol cols="12">
      <LayoutWidget :title="$t('pages.games.header')">
        <template #widget-content>
          {{ $t('pages.games.text') }}
        </template>
      </LayoutWidget>
    </VCol>
    <VCol v-for="row in data" :key="row.slug" cols="12" class="entry-row">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <VRow class="align-center entry" @click="navigateToGame(row.slug)">
            <VCol cols="12" class="clickable">
              {{ row.name }}
            </VCol>
          </VRow>
        </template>
      </LayoutWidget>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import useGameInformation from '~/composables/pages/gaming/useGameInformation'
import useSettings from '~/composables/useSettings'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.gaming.games'),
})

const $gameInformation = useGameInformation()
const { settings } = useSettings()

const { data } = await useAsyncData('games-list', async () => {
  return await $gameInformation.apiList(settings.value.config.language)
})

const navigateToGame = (slug: string) => {
  // eslint-disable-next-line @typescript-eslint/no-floating-promises
  navigateTo(`/gaming/games/${slug}`)
}
</script>

<style lang="scss" scoped>
.template-list {
  .entry-row {
    &:nth-child(even) {
      .entry {
        color: rgb(var(--v-theme-primary));
      }
    }

    &:nth-child(odd) {
      .entry {
        color: rgb(var(--v-theme-secondary));
      }
    }
  }
}

.clickable {
  cursor: pointer;
  transition: opacity 0.2s ease;

  &:hover {
    opacity: 0.7;
  }
}
</style>
