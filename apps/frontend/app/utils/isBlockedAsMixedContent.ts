// A page loaded over https may not fetch a stream over http or ws: the browser blocks it as mixed content without an
// error the player could tell from a stream that is offline
export const isBlockedAsMixedContent = (
  url: string,
  pageProtocol: string,
): boolean => pageProtocol === 'https:' && /^(?:http|ws):\/\//i.test(url.trim())
