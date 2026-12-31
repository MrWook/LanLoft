import type { Ref } from 'vue'
import useApiCall from '~/composables/utils/useApiCall'
import { type CreateMarkupFilePayloadSchema } from '@repo/shared/src/api/markup/createMarkupFile.schema'

export interface UploadMarkdownFilePayload {
  file: File
  filename: string
}

interface UpdateModelOptions {
  element: EventTarget | null
  model: Ref<string>
  result: string
}

interface FileLoopOptions {
  event: ClipboardEvent
  model: Ref<string>
}

const usePasteFile = () => {
  const $config = useRuntimeConfig()
  const updateModel = ({ element, model, result }: UpdateModelOptions) => {
    // merged the newly pasted text with original text
    if (!element) {
      return
    }
    // @ts-expect-error
    const cursorPosStart = element.selectionStart
    // @ts-expect-error
    const cursorPosEnd = element.selectionEnd
    const textBefore = model.value.substring(0, cursorPosStart)
    const textAfter = model.value.substring(cursorPosEnd, model.value.length)
    // insert text manually by updating model to trigger msd-elastic directive
    // eslint-disable-next-line no-param-reassign
    model.value = textBefore + result + textAfter
    // move cursor to correct position after paste
    setTimeout(() => {
      // @ts-expect-error
      // eslint-disable-next-line @typescript-eslint/restrict-plus-operands,no-param-reassign
      element.selectionStart = cursorPosStart + result.length
      // @ts-expect-error
      // eslint-disable-next-line @typescript-eslint/restrict-plus-operands,no-param-reassign
      element.selectionEnd = cursorPosStart + result.length
    })
  }

  const uploadMarkdownFile = async ({ file }: UploadMarkdownFilePayload) => {
    const formData = new FormData()
    formData.append('file', file)

    const response = await useApiCall<CreateMarkupFilePayloadSchema>(
      '/markup/file',
      {
        method: 'post',
        body: formData,
      },
    )
    if (response) {
      const imageUrl = `${$config.public.staticUrl}/${response.filename}`
      return `![${response.filename}](${imageUrl})`
    }
    return null
  }

  const fileLoop = async ({ event, model }: FileLoopOptions, index: number) => {
    const file = event.clipboardData!.files[index]
    const filename = event.clipboardData!.getData('Text')
    // eslint-disable-next-line no-await-in-loop
    const result = await uploadMarkdownFile({
      file,
      filename,
    })
    if (result) {
      updateModel({
        element: event.target,
        model,
        result,
      })
    }
  }

  const pasteFile = async (event: ClipboardEvent, model: Ref<string>) => {
    if (!event.clipboardData) {
      return
    }
    const amountOfFiles = event.clipboardData.files.length
    if (amountOfFiles < 1) {
      return
    }
    // actually typing on the element, stop paste progation to outside paste handler
    event.stopPropagation()
    // intercept paste and format the text
    event.preventDefault()

    for (let i = 0; i < event.clipboardData.files.length; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await fileLoop(
        {
          event,
          model,
        },
        i,
      )
    }
  }

  return pasteFile
}

export default usePasteFile
