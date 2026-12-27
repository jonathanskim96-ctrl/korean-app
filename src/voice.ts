/** Korean speech from a voice installed on this computer only, so no text is sent online. */
export function createVoice() {
  const synth: SpeechSynthesis | undefined = window.speechSynthesis;
  const list = () => synth?.getVoices().filter((v) => v.localService && /^ko([-_]|$)/i.test(v.lang)) ?? [];
  const find = () => list()[0];
  const waiting = new Set<() => void>();
  let listening = false;
  let answerDue = false; // the learner has just answered, so the next answer screen reads it aloud
  function say(texts: readonly string[]): void {
    const voice = find();
    if (!synth || !voice) return;
    synth.cancel();
    for (const text of texts) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      synth.speak(utterance);
    }
  }
  function stop(): void {
    answerDue = false;
    synth?.cancel();
  }
  synth?.getVoices(); // some browsers start loading voices only when first asked
  return {
    available: () => !!find(),
    /** Every Korean voice on this device, for the new course to take turns between. */
    voices: list,
    /** Voices can load late. Calls back once one exists. */
    whenAvailable(show: () => void): void {
      if (find()) return show();
      waiting.add(show);
      if (listening || !synth) return;
      listening = true;
      synth.addEventListener('voiceschanged', () => {
        if (!find()) return;
        for (const callback of waiting) callback();
        waiting.clear();
      });
    },
    speak: (text: string) => say([text]),
    /** One after another. */
    speakAll: say,
    stop,
    /** Called when the learner answers a question. Whatever was playing stops. */
    answered(): void {
      stop();
      answerDue = true;
    },
    /**
     * Reads an answer screen aloud, only straight after answering: not when a saved answer is shown again.
     * It waits for the screen to be drawn, which stops whatever the screen before was saying.
     */
    speakAnswer(text: string): void {
      if (!answerDue) return;
      answerDue = false;
      queueMicrotask(() => say([text]));
    },
  };
}
export type Voice = ReturnType<typeof createVoice>;
