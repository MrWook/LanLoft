import { computed, ref, type ComputedRef, type Ref } from 'vue'
import pollInterval from '~/utils/pollInterval'

export interface ServerClock {
  // the server's time, ticking every pollInterval
  now: ComputedRef<Date>
  // the device's own time, for waits that only count from now and never compare with a time of the server
  deviceNow: Readonly<Ref<Date>>
  // server time minus the clock of the device
  offset: Readonly<Ref<number>>
  // takes the offset from the server time of an answer
  sync: (serverTime: string) => void
}

// A kiosk or a stream PC on the LAN may run without NTP, so its clock can be minutes or hours off. A page that shows
// what runs now, or drops what has grown old, compares the server's times with this clock instead of the device's,
// once an answer that carries the server's time has arrived; until then it counts with the device's clock.
const useServerClock = (): ServerClock => {
  const deviceNow = useNow({
    scheduler: (callback) => useIntervalFn(callback, pollInterval),
  })
  const offset = ref(0)
  const now = computed(() => new Date(deviceNow.value.getTime() + offset.value))
  const sync = (serverTime: string) => {
    const time = Date.parse(serverTime)
    if (!Number.isNaN(time)) {
      offset.value = time - Date.now()
    }
  }
  return { now, deviceNow, offset, sync }
}

export default useServerClock
