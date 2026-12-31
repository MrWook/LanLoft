// Lets the browser fetch the file itself, so a large one streams to disk instead of being held in the page's memory
// first. The response names the file (content-disposition), the download attribute only keeps the page in place.
export default function downloadUrl(url: string) {
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', '')
  document.body.appendChild(link)
  link.click()
  link.remove()
}
