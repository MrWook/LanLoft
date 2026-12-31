import { getAudioContext } from '~/utils/playChime'

const NOTE_LENGTH = 0.08
const GAP = 0.02
const ATTACK = 0.01
// quieter than the chime, a chat can ping often
const LOUDEST = 0.15
// an exponential fade can't reach 0, this is silent
const SILENT = 0.0001

const playNote = (audio: AudioContext, frequency: number, at: number): void => {
  const oscillator = audio.createOscillator()
  const volume = audio.createGain()
  oscillator.type = 'sine'
  oscillator.frequency.value = frequency
  // a fast attack and decay, so the note is a short tick
  volume.gain.setValueAtTime(SILENT, at)
  volume.gain.exponentialRampToValueAtTime(LOUDEST, at + ATTACK)
  volume.gain.exponentialRampToValueAtTime(SILENT, at + NOTE_LENGTH)
  oscillator.connect(volume).connect(audio.destination)
  oscillator.start(at)
  oscillator.stop(at + NOTE_LENGTH)
}

// Two short rising notes, in no way like the long falling bell of an announcement
export default function playChatBlip(): void {
  const audio = getAudioContext()
  // a context created before the user clicked on the page starts suspended
  void audio.resume()
  const now = audio.currentTime
  // A5, then E6
  playNote(audio, 880, now)
  playNote(audio, 1318.5, now + NOTE_LENGTH + GAP)
}
