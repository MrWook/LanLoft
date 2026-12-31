<template>
  <NuxtLayout name="default">
    <div>such an error</div>
    <!--    <VLayout>-->
    <!--      <VContainer>-->
    <!--        <VRow>-->
    <!--          <VCol cols="12" justify="center" align="center">-->
    <!--            <h1>-->
    <!--              {{ $t(`fetch.errors.${type}`) }}-->
    <!--            </h1>-->
    <!--          </VCol>-->
    <!--          <VCol cols="12" justify="center" align="center">-->
    <!--            <NuxtLink v-if="error.statusCode !== 403" to="/frontend/src/public">-->
    <!--              {{ $t(`home`) }}-->
    <!--            </NuxtLink>-->
    <!--          </VCol>-->
    <!--        </VRow>-->
    <!--      </VContainer>-->
    <!--    </VLayout>-->
  </NuxtLayout>
</template>

<script lang="ts" setup>
import type { LooseObject } from '~~/apps/frontend/types'
//
// interface Props {
//   error: LooseObject
// }
//
// const props = defineProps<Props>()
//
// const type = computed(() => {
//   switch (props.error.statusCode) {
//     case 403:
//       return 'accessDenied'
//     case 404:
//       return 'notFound'
//     default:
//       return 'serverError'
//   }
// })
//
// useHead({
//   title: type,
// })
</script>
<style></style>
