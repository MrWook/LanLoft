import { toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'

// A route that works out what is current when it is called pushes no topic once a time it named has come, so the page
// refetches once its clock passed that time. It does so once per time: should the answer still name the same time (the
// server's clock a little behind, or a failed request), it tries again after retryDelay rather than on every tick.
const useRefreshWhenPassed = (
  changeAt: MaybeRefOrGetter<number | null>,
  now: Readonly<Ref<Date>>,
  refresh: () => unknown,
  retryDelay = 60_000,
): void => {
  const last: { changeAt: number | null; refreshedAt: number } = {
    changeAt: null,
    refreshedAt: 0,
  }
  watch(now, (current) => {
    const time = toValue(changeAt)
    if (time === null || current.getTime() < time) {
      return
    }
    if (
      time === last.changeAt &&
      current.getTime() - last.refreshedAt < retryDelay
    ) {
      return
    }
    last.changeAt = time
    last.refreshedAt = current.getTime()
    void refresh()
  })
}

export default useRefreshWhenPassed
