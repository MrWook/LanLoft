import type { DataTableHeader as VuetifyDataTableHeader } from 'vuetify'

export enum Language {
  DE = 'de',
  EN = 'en',
}

export declare type WithId<TSchema> = TSchema & {
  id: number
}

// TODO this is currently an internal vuetify type so we need to redeclare them
export interface VFormRef {
  validate: () => Promise<{
    valid: boolean
    errors: { id: string | number; errorMessages: string[] }[]
  }>
  resetValidation: () => void
  isValid: boolean
  errorMessages: string[]
}

// Vuetify's header with the key and title every table of ours sets, as DataTableCards reads both
export type DataTableHeader = VuetifyDataTableHeader & {
  key: string
  title: string
}
