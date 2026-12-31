export default function download(file: Blob, filename: string) {
  // eslint-disable-next-line compat/compat
  const url = window.URL.createObjectURL(new Blob([file]))
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename) // or any other extension
  document.body.appendChild(link)
  link.click()
}
