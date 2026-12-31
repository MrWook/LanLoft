<template>
  <VNavigationDrawer
    v-model="isDrawerOpen"
    class="layout-sidebar"
    data-testid="layout-sidebar"
  >
    <VList :items="items" color="primary">
      <template #append="{ item }">
        <VBadge
          v-if="item.value === 'users' && pendingCount > 0"
          :content="pendingCount"
          color="warning"
          inline
          data-testid="sidebar-pending-badge"
        />
        <VBadge
          v-if="item.value === 'chat' && chatUnread > 0"
          :content="
            chatUnread > CHAT_UNREAD_CAP ? `${CHAT_UNREAD_CAP}+` : chatUnread
          "
          color="primary"
          inline
          data-testid="sidebar-chat-badge"
        />
      </template>
    </VList>
    <template #append>
      <div class="sidebar-footer text-caption text-medium-emphasis">
        © {{ new Date().getFullYear() }} {{ author }}
      </div>
    </template>
  </VNavigationDrawer>
</template>

<script lang="ts" setup>
import { mdiHome } from '@mdi/js'
import pkg from '~~/package.json'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { CHAT_UNREAD_CAP } from '@repo/shared/src/api/general/chat/chat.schema'
import usePendingSignUps from '~/composables/admin/usePendingSignUps'
import useChatUnread from '~/composables/useChatUnread'
import useFaviconBadge from '~/composables/utils/useFaviconBadge'
import type { MenuRoutes } from '~/composables/useSettings'

interface Props {
  modelValue?: boolean
  menu?: MenuRoutes[]
}

const props = defineProps<Props>()
const isDrawerOpen = useModelWrapper<boolean>(props)
const { author } = pkg

const $i18n = useI18n()
const { count: pendingCount } = usePendingSignUps()
const { count: chatUnread } = useChatUnread()
useFaviconBadge(chatUnread)
// Every page in view at once: a group becomes a heading over its pages, instead
// of a collapsed group that hides them and indents them until their names are cut off
const items = computed(() => {
  const home = {
    title: $i18n.t('home'),
    value: 'home',
    // exact, as every path starts with /
    props: { to: '/', exact: true, prependIcon: mdiHome },
  }
  const sections = (props.menu ?? []).flatMap((entry) => {
    if (!entry.children) {
      return [{ title: entry.title, value: entry.key, props: entry.props }]
    }
    return [
      { type: 'subheader', title: entry.title, value: entry.key },
      ...entry.children.map((child) => ({
        title: child.title,
        // names the entry for the badge of the sign-ups
        value: child.key,
        props: child.props,
      })),
    ]
  })
  return [home, ...sections]
})
</script>

<style lang="scss" scoped>
.sidebar-footer {
  padding: 12px 16px;
}

.layout-sidebar {
  :deep(.v-list-subheader) {
    min-height: 0;
    padding-block: 20px 6px;
    font-size: 0.75rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: rgb(var(--v-theme-dim));
  }

  :deep(.v-list-item--active) {
    // the lit pixel of a scoreboard marks the page in view, instead of a tinted bar. A background, since Vuetify keeps
    // the item's ::after for its focus ring.
    background: linear-gradient(
        rgb(var(--v-theme-primary)),
        rgb(var(--v-theme-primary))
      )
      no-repeat right 16px center / 6px 6px;

    > .v-list-item__overlay {
      opacity: 0.08;
    }
  }
}
</style>
