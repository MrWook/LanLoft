import { shallowRef } from 'vue'

// The entries whose request is running, so a second click while it runs sends nothing and the button can show the
// request. The key names the entry, a page that changes one thing only passes the same key every time.
const usePendingIds = <Key extends number | string>() => {
  const pendingIds = shallowRef<readonly Key[]>([])

  const isPending = (key: Key): boolean =>
    pendingIds.value.some((pending) => pending === key)

  // Resolves false without calling the action while the same key is still running.
  const run = async <Result>(
    key: Key,
    action: () => Promise<Result>,
  ): Promise<Result | false> => {
    if (isPending(key)) {
      return false
    }
    pendingIds.value = [...pendingIds.value, key]
    try {
      return await action()
    } finally {
      pendingIds.value = pendingIds.value.filter((pending) => pending !== key)
    }
  }

  return { isPending, run }
}

export default usePendingIds
