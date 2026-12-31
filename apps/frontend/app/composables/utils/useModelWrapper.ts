import { getCurrentInstance } from 'vue'
import type { LooseObject } from '~/types'

export default function useModelWrapper<ModelType>(
  props: LooseObject,
  name = 'modelValue',
) {
  const instance = getCurrentInstance()
  return computed<ModelType>({
    get: () => props[name],
    set: (value) => {
      instance!.emit(`update:${name}`, value)
    },
  })
}
