<template>
  <NuxtLayout name="default">
    <VLayout>
      <VContainer>
        <VRow>
          <VCol cols="12" class="justify-center align-center">
            <h1>
              {{ $t(`fetch.errors.${type}`) }}
            </h1>
          </VCol>
          <VCol class="justify-center align-center" cols="12">
            <NuxtLink v-if="error.statusCode !== 403" to="/">
              {{ $t(`home`) }}
            </NuxtLink>
          </VCol>
        </VRow>
      </VContainer>
    </VLayout>
  </NuxtLayout>
</template>

<script lang="ts" setup>
import type { LooseObject } from '~~/apps/frontend/types'

interface Props {
  error: LooseObject
}

const props = defineProps<Props>()

const type = computed(() => {
  switch (props.error.statusCode) {
    case 403:
      return 'accessDenied'
    case 404:
      return 'notFound'
    default:
      return 'serverError'
  }
})

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t(`fetch.errors.${type.value}`)),
})
</script>
<style></style>
