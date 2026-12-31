import { getCurrentInstance } from 'vue'

export default function useModelWrapper<ModelType>(
  props: object,
  name = 'modelValue',
) {
  const instance = getCurrentInstance()
  return computed<ModelType>({
    get: () => (props as Record<string, ModelType>)[name],
    set: (value) => {
      instance?.emit(`update:${name}`, value)
    },
  })
}
