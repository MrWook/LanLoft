import { tz } from '@date-fns/tz'
import useSettings from '~/composables/useSettings'

// Every date the app shows is in the time zone of the LAN party (the setting timeZone), not in the one of the device
// that renders it: the server renders a page in the zone of its clock and the browser takes it over in the one of the
// attendee's device, which only match by chance (a container runs in UTC). $d gets the zone through its formats
// (plugins/timeZone.ts), date-fns with every call, e.g. format(date, 'HH:mm', { in: inTimeZone.value }).
// The timetable calendar and FormDayTimePicker know no zone either, so they get wall-clock strings of the party's
// zone from utils/wallClock.ts.
export default () => {
  const { settings } = useSettings()

  const timeZone = computed(() => settings.value.config.timeZone)
  const inTimeZone = computed(() => tz(timeZone.value))

  return {
    timeZone,
    inTimeZone,
  }
}
