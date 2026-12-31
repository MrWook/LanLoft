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

export default function markdownFactory(api: string) {
  const showdownExtensions = {
    // encode html tag brackets to prevent direct insertion of html
    sanitizeHtml: {
      type: 'lang',
      regex: /<(.*?)>/g,
      replace: '&lt;$1&gt;',
    },
    replaceEmailLink: {
      type: 'lang',
      regex: /\[(.*?)]\((mailto:.*?)\)/gi,
      replace(...args: string[]) {
        return `<${args[2].replace('mailto:', '')}>`
      },
    },
    parseImgDimensions: {
      type: 'output',
      regex: /<img src="([^>]*)" alt="([^>]*)"/g,
      replace(...args: string[]) {
        let template = args[0]
        let srcUrl = args[1]
        if (srcUrl.startsWith('/static')) {
          srcUrl = `${api}${srcUrl}`
          template = args[0].replace(args[1], srcUrl)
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
