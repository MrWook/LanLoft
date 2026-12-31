import { onMounted, readonly, ref, watch } from 'vue'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { PendingCountPayloadSchema } from '@repo/shared/src/api/admin/users/pendingCount.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import usePermissions from '~/composables/usePermissions'

// The number of sign-ups waiting for approval, for the badge of the users entry. Only a user who may count them
// asks, since the route answers nobody else.
export default function usePendingSignUps() {
  const $permissions = usePermissions()
  const count = ref(0)

  const refresh = async () => {
    // A lost permission (a view-as, another user) drops the count, as the badge would show a number the viewer
    // may no longer see.
    if (!$permissions.checkPermissionByRouteName('usersPendingCount')) {
      count.value = 0
      return
    }
    const response = await useApiCall<PendingCountPayloadSchema>(
      '/admin/users/pending-count',
      {},
    )
    // A failed request keeps the last count instead of claiming that nothing is waiting.
    if (response) {
      count.value = response.count
    }
  }

  // The first count loads in the browser only, as the server would throw the answer away. The permissions arrive after
  // the layout is set up on a fresh login, so a later grant loads it too. The watch starts on mount, as the first load
  // already covers a grant that arrived before, which a watch from the setup would load a second time.
  onMounted(() => {
    void refresh()
    watch(
      () => $permissions.checkPermissionByRouteName('usersPendingCount'),
      () => {
        void refresh()
      },
    )
  })
  useLiveUpdates(LiveUpdateTopic.USERS, refresh)

  return { count: readonly(count) }
}
