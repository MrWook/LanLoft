import showdown from 'showdown'
import xss from 'xss'

export const htmlCharMap = {
  '<': '&lt;',
  '>': '&gt;',
  // convert mustaches to save characters
  // html-code must also be converted
  // see https://github.com/vuejs/vue/issues/4223 for reasons
  '{': '[',
  '}': ']',
  '&#123;': '[',
  '&#125;': ']',
}

// siehe https://github.com/leizongmin/js-xss für options
const sanitizeInput = (text: string) =>
  xss(text, {
    onIgnoreTagAttr(tag, name, value) {
      if (name === 'id' && /^h\d$/.test(tag)) {
        return `id="${value
          // allow only whitelisted chars
          .replace(/[^a-z0-9äöüÄÖÜß]/gi, '-')
          // remove double '-'
          .replace(/(-)+/g, '-')}"`
      }
      return undefined // default behaviour
    },
  })

// Escaped html brackets are kept as placeholders until the html is rendered.
// Escaping them as `&lt;`/`&gt;` right away would make showdown escape them a
// second time inside code (`&amp;lt;`)
const escapedLt = '\uE000'
const escapedGt = '\uE001'

// <https://…>, <www.…> and <name@example.com> links, same syntax as showdown
const autoLinkRegex =
  /^<(?:(?:(?:https?|ftp|dict):\/\/|www\.)[^'"<>\s]+|(?:mailto:)?[-.\w]+@[-a-z0-9]+(?:\.[-a-z0-9]+)*\.[a-z]+)>$/i

const escapeHtml = (text: string) =>
  text
    .replace(/[\uE000\uE001]/g, '')
    // [^<>] so a tag can't hide behind another `<`, e.g. `<<img …>>`
    .replace(/<([^<>]*)>/g, (match: string, content: string) =>
      autoLinkRegex.test(match) ? match : `${escapedLt}${content}${escapedGt}`,
    )

const restoreEscapedHtml = (html: string) =>
  html.replace(/\uE000/g, '&lt;').replace(/\uE001/g, '&gt;')

export default function markdownFactory(api: string) {
  const showdownExtensions = {
    // encode html tag brackets to prevent direct insertion of html
    sanitizeHtml: {
      type: 'lang',
      filter: escapeHtml,
    },
    replaceEmailLink: {
      type: 'lang',
      regex: /\[(.*?)]\((mailto:.*?)\)/gi,
      replace(...args: string[]) {
        return `<${args[2].replace('mailto:', '')}>`
      },
    },
    restoreEscapedHtml: {
      type: 'output',
      filter: restoreEscapedHtml,
    },
    parseImgDimensions: {
      type: 'output',
      regex: /<img src="([^>]*)" alt="([^>]*)"/g,
      replace(...args: string[]) {
        let template = args[0]
        let srcUrl = args[1]
        // an upload of the API, stored without its url
        if (srcUrl.startsWith('/static') || srcUrl.startsWith('/public/')) {
          srcUrl = `${api}${srcUrl}`
          // a function, so `$&` etc. in the url are not replacement patterns
          template = args[0].replace(args[1], () => srcUrl)
        }
        return `${template} width="50%" height="50%"`
      },
    },
    sanitizeOutputXSS: {
      type: 'output',
      filter: sanitizeInput,
    },
  }

  // register extensions
  Object.keys(showdownExtensions).forEach((key) => {
    showdown.extension(
      key,
      showdownExtensions[key as keyof typeof showdownExtensions],
    )
  })

  // create converter
  const converter = new showdown.Converter({
    tables: true,
    strikethrough: true,
    // Parses line breaks as like GitHub does, without needing 2 spaces at the end of the line
    simpleLineBreaks: true,
    // allow custom ids like `# myHeader {realId}`
    customizedHeaderId: true,
    rawHeaderId: true,
    extensions: Object.values(showdownExtensions),
  })

  return (markdown: string) => converter.makeHtml(markdown)
}
