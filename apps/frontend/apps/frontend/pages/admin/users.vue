<template>
  <div>{{ data }}</div>
</template>

<script lang="ts" setup>
import useApiCall from '~/composables/utils/useApiCall'
import type { DataTableHeader } from '~/types'

export interface User {
  id: number
  username: string
  status: number
  isSuper: number
  permissionGroupId: number
}
const { data } = await useAsyncData<User[]>('user-list', async () => {
  return await useApiCall<User[]>('/admin/users', {
    method: 'get',
  })
})

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.admin.users'),
})
// here is custom page stuff
const headers: DataTableHeader[] = [
  {
    title: $i18n.t('pages.users.table.username'),
    key: 'username',
  },
  {
    title: $i18n.t('pages.users.table.status'),
    key: 'status',
  },
  {
    title: $i18n.t('pages.users.table.permissionGroup'),
    key: 'permissionGroupId',
  },
  {
    title: $i18n.t('pages.users.table.actions'),
    key: 'actions',
  },
]
</script>
