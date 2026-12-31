import type { Ref } from 'vue'
import useApiCall from '~/composables/utils/useApiCall'
import type { CreateMarkupFilePayloadSchema } from '@repo/shared/src/api/markup/createMarkupFile.schema'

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

// The <input> or <textarea> the paste landed in; its selection is null on an input type without one (e.g. number)
interface TextField {
  selectionStart: number | null
  selectionEnd: number | null
}

const isTextField = (
  element: EventTarget,
): element is EventTarget & TextField => 'selectionStart' in element

const usePasteFile = () => {
  const updateModel = ({ element, model, result }: UpdateModelOptions) => {
    // merged the newly pasted text with original text
    if (!element || !isTextField(element)) {
      return
    }
    const cursorPosStart = element.selectionStart ?? 0
    const cursorPosEnd = element.selectionEnd ?? 0
    const textBefore = model.value.substring(0, cursorPosStart)
    const textAfter = model.value.substring(cursorPosEnd, model.value.length)
    // insert text manually by updating model to trigger msd-elastic directive

    model.value = textBefore + result + textAfter
    // move cursor to correct position after paste
    setTimeout(() => {
      element.selectionStart = cursorPosStart + result.length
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
      // relative, the markdown renderer puts the API url of the moment in front, so the image survives a change of it
      const imageUrl = `/public/images/${response.filename}`
      return `![${response.filename}](${imageUrl})`
    }
    return null
  }

  const fileLoop = async ({ event, model }: FileLoopOptions, index: number) => {
    const { clipboardData } = event
    if (!clipboardData) {
      return
    }
    const file = clipboardData.files[index]
    const filename = clipboardData.getData('Text')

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
