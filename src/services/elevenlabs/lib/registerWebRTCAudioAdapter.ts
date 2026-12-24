import {
  setWebRTCAudioAdapterFactory,
  type AnalysisResult,
  type WebRTCAudioAdapter,
} from "@elevenlabs/client/internal"

type RemoteTrack = Parameters<WebRTCAudioAdapter["attachRemoteTrack"]>[0]

const NO_ANALYSIS: AnalysisResult = {
  volumeProvider: {
    getVolume: () => 0,
    getByteFrequencyData: (buffer) => buffer.fill(0),
  },
}

class SafeWebRTCAudioAdapter implements WebRTCAudioAdapter {
  private audioElements: HTMLAudioElement[] = []
  private inputContext: AudioContext | null = null
  private inputAnalyser: AnalyserNode | null = null
  private volume = 1

  async attachRemoteTrack(track: RemoteTrack, outputDeviceId: string | null) {
    const audio = track.attach()
    audio.autoplay = true
    audio.controls = false
    audio.volume = this.volume
    audio.style.display = "none"
    document.body.appendChild(audio)
    this.audioElements.push(audio)

    if (outputDeviceId && typeof audio.setSinkId === "function") {
      await audio.setSinkId(outputDeviceId)
    }
  }

  setupInputAnalysis(mediaStreamTrack: MediaStreamTrack): AnalysisResult {
    this.inputContext?.close().catch(() => undefined)

    const context = new AudioContext()
    const analyser = context.createAnalyser()
    const source = context.createMediaStreamSource(new MediaStream([mediaStreamTrack]))
    source.connect(analyser)
    this.inputContext = context
    this.inputAnalyser = analyser

    return {
      volumeProvider: {
        getVolume: () => {
          if (this.inputAnalyser == null) return 0
          const samples = new Float32Array(this.inputAnalyser.fftSize)
          this.inputAnalyser.getFloatTimeDomainData(samples)
          const rms = Math.sqrt(
            samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length
          )
          return Math.min(1, rms)
        },
        getByteFrequencyData: (buffer) => {
          this.inputAnalyser?.getByteFrequencyData(buffer)
          if (this.inputAnalyser == null) buffer.fill(0)
        },
      },
      analyser,
    }
  }

  async setupOutputAnalysis() {
    // Playback is handled by the audio element; skipping this optional analysis
    // avoids the SDK worklet's resampler-ready message being parsed as audio.
    return NO_ANALYSIS
  }

  setVolume(volume: number) {
    this.volume = volume
    this.audioElements.forEach((audio) => {
      audio.volume = volume
    })
  }

  async setOutputDevice(deviceId: string) {
    await Promise.all(
      this.audioElements.map(async (audio) => {
        if (typeof audio.setSinkId !== "function") {
          throw new Error("Output device selection is not supported in this browser")
        }
        await audio.setSinkId(deviceId)
      })
    )
  }

  cleanup() {
    this.inputContext?.close().catch(() => undefined)
    this.inputContext = null
    this.inputAnalyser = null
    this.audioElements.forEach((audio) => audio.remove())
    this.audioElements = []
  }
}

export function registerWebRTCAudioAdapter() {
  setWebRTCAudioAdapterFactory(() => new SafeWebRTCAudioAdapter())
}
