import { format } from 'date-fns'

export const ruleRequire = (value: any) => {
  if (value || value === 0) {
    return true
  }
  return 'is required.'
}

export const ruleMinDate = (minDate: Date) => {
  return (value: string) => {
    const date = new Date(value).getTime()
    if (date >= minDate.getTime()) {
      return true
    }
    return `needs to be later than ${format(minDate, 'yyyy-MM-dd, HH:mm')}.`
  }
}

export default {
  ruleRequire,
  ruleMinDate,
}
