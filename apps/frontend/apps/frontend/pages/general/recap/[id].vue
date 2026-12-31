<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="recap"
        :title="party?.name ?? $t('pages.recap.header')"
      >
        <template #prepend>
          <VBtn
            to="/general/recap"
            :icon="mdiArrowLeft"
            :aria-label="$t('pages.recap.back')"
            variant="text"
          />
        </template>
      </LayoutWidgetPageHeader>
      <p
        v-if="party"
        class="text-body-2 text-medium-emphasis"
        data-testid="party-days"
      >
        {{ formatPartyDate(party.start, locale) }} –
        {{ formatPartyDate(party.end, locale) }}
      </p>
    </VCol>
    <VCol v-if="party" cols="12">
      <PartyRecap :recap="party.recap" />
    </VCol>
    <VCol v-else-if="isLoaded" cols="12">
      <p class="text-medium-emphasis" data-testid="party-not-found">
        {{ $t('pages.recap.notFound') }}
      </p>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import { mdiArrowLeft } from '@mdi/js'
import LayoutWidgetPageHeader from '~/components/layout/Widget/LayoutWidgetPageHeader.vue'
import PartyRecap from '~/components/pages/general/PartyRecap.vue'
import useParties from '~/composables/pages/general/useParties'
import formatPartyDate from '~/utils/formatPartyDate'
import type { PartyDetailPayload } from '@repo/shared/src/api/general/parties/partyDetail.schema'

const $i18n = useI18n()
const { locale } = $i18n

const party = ref<PartyDetailPayload | null>(null)
// tells a party that does not exist from one that is still loading
const isLoaded = ref(false)

const $parties = useParties()
// the money of the recap depends on the login, so the browser loads it
onMounted(async () => {
  const id = String(useRoute().params.id)
  // An id that is no number names no party, so the page says so without asking the server for /parties/NaN.
  if (/^[1-9]\d*$/.test(id)) {
    party.value = await $parties.apiDetail(Number(id))
  }
  isLoaded.value = true
})

useHead({
  title: computed(() => party.value?.name ?? $i18n.t('menu.general.recap')),
})
</script>
