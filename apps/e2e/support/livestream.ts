import fs from 'node:fs'
import path from 'node:path'
import type { Page } from '@playwright/test'

// A 3 second clip in the format OBS streams, H.264 and AAC in FLV, made with
// ffmpeg -f lavfi -i testsrc2=size=320x180:rate=25:duration=3 -f lavfi -i sine=frequency=440:sample_rate=44100:duration=3
//   -c:v libx264 -profile:v baseline -pix_fmt yuv420p -g 25 -b:v 80k -c:a aac -b:a 32k -shortest -f flv livestream.flv
const clip = fs.readFileSync(path.join(__dirname, 'livestream.flv'))

// Answers the page's requests for the stream url with the clip, like a stream server whose stream ends after 3 seconds.
// The player fetches the stream from another origin than the page, so the answer allows that like the server has to.
export const serveLivestream = async (page: Page, url: string) => {
  await page.route(url, (route) =>
    route.fulfill({
      contentType: 'video/x-flv',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: clip,
    }),
  )
}

// Waits until the video has played the given seconds of the stream, which shows that the browser plays it
export const waitForPlayback = async (page: Page, seconds: number) => {
  await page.waitForFunction(
    (minimum) => (document.querySelector('video')?.currentTime ?? 0) > minimum,
    seconds,
  )
}
