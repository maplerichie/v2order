export const useTTS = () => {
  const speak = (text: string, onEnd?: () => void) => {
    if (!("speechSynthesis" in window)) {
      console.warn("Speech synthesis not supported in this browser.")
      if (onEnd) onEnd()
      return
    }

    // Cancel any ongoing speaking
    window.speechSynthesis.cancel()

    const utterance = new SpeechSynthesisUtterance(text)
    utterance.rate = 1.0
    utterance.pitch = 1.0

    const setVoiceAndSpeak = () => {
      const voices = window.speechSynthesis.getVoices()
      // Prefer local en-US voice, fall back to any en-US, fall back to first voice
      let voice = voices.find((v) => v.lang.startsWith("en-US") && v.localService)
      if (!voice) {
        voice = voices.find((v) => v.lang.startsWith("en-US"))
      }
      if (!voice && voices.length > 0) {
        voice = voices[0]
      }
      if (voice) {
        utterance.voice = voice
      }

      if (onEnd) {
        utterance.onend = () => onEnd()
        utterance.onerror = () => onEnd()
      }

      window.speechSynthesis.speak(utterance)
    }

    // voices might load asynchronously
    if (window.speechSynthesis.getVoices().length === 0) {
      window.speechSynthesis.onvoiceschanged = () => {
        setVoiceAndSpeak()
        window.speechSynthesis.onvoiceschanged = null // clean up
      }
    } else {
      setVoiceAndSpeak()
    }
  }

  const stop = () => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel()
    }
  }

  return { speak, stop }
}
