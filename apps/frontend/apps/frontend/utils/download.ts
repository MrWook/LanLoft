export default function download(file: Blob, fileName: string) {
  // eslint-disable-next-line compat/compat
  const url = window.URL.createObjectURL(new Blob([file]))
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', fileName) // or any other extension
  document.body.appendChild(link)
  link.click()
}
