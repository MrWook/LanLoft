export type LooseObject = Record<string, any>

export enum Language {
  DE = 'de',
  EN = 'en',
}

export interface ApiAddResponse {
  id: number
  fileId: number
}
export interface ApiFileResponse {
  id: number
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

type DataTableCompareFunction<T = any> = (a: T, b: T) => number
type SelectItemKey =
  | boolean
  | string
  | (string | number)[]
  | ((item: Record<string, any>, fallback?: any) => any)
export interface DataTableHeader {
  key: string
  value?: SelectItemKey
  title: string
  colspan?: number
  rowspan?: number
  fixed?: boolean
  align?: 'start' | 'end' | 'center'
  width?: number | string
  minWidth?: string
  maxWidth?: string
  sortable?: boolean
  sort?: DataTableCompareFunction
}
