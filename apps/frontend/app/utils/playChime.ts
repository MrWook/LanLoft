// how long a tone takes to fade out, in seconds
const TONE_LENGTH = 1.5
// the second tone starts while the first one still rings
const SECOND_TONE_AFTER = 0.4
const LOUDEST = 0.3
// an exponential fade can't reach 0, this is silent
const SILENT = 0.0001

// One context for the whole document, browsers limit how many a page can open
let context: AudioContext | undefined

// Shared with the chat blip, so the page keeps to one context
export const getAudioContext = (): AudioContext => {
  context ??= new AudioContext()
  return context
}

// A context the page first creates in a tab in the background, outside a click or a key press, may stay suspended,
// so the sound of a message that arrives there is lost. Started on the user's first click or key press instead.
export const unlockAudio = (): void => {
  void getAudioContext().resume()
}

const playTone = (audio: AudioContext, frequency: number, at: number) => {
  const oscillator = audio.createOscillator()
  const volume = audio.createGain()
  oscillator.frequency.value = frequency
  // a quick attack and a long fade, like a struck bell
  volume.gain.setValueAtTime(SILENT, at)
  volume.gain.exponentialRampToValueAtTime(LOUDEST, at + 0.02)
  volume.gain.exponentialRampToValueAtTime(SILENT, at + TONE_LENGTH)
  oscillator.connect(volume).connect(audio.destination)
  oscillator.start(at)
  oscillator.stop(at + TONE_LENGTH)
}

// A two-tone chime like the one before a station announcement. Generated instead of loaded from a file, so there
// is nothing to download and no license to keep track of.
export default function playChime() {
  const audio = getAudioContext()
  // a context created before the user clicked on the page starts suspended
  void audio.resume()
  const now = audio.currentTime
  // E5, then C5
  playTone(audio, 659.25, now)
  playTone(audio, 523.25, now + SECOND_TONE_AFTER)
}
