let activeAudio: HTMLAudioElement | null = null;
let autoGreetCompleted = false;

function speakFallbackFemaleWelcome(onEnded?: () => void): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnded?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      'السلام علیکم! یو ایم آر پرفیوم میں خوش آمدید۔ عمر خاصخیلی کی خاص لگژری خوشبوؤں کی دنیا میں آپ کا استقبال ہے۔'
    );
    const voices = window.speechSynthesis.getVoices();
    const preferredUrduFemale =
      voices.find((v) => /ur-pk|urdu/i.test(v.lang) && /female|uzma|asma|aisha/i.test(v.name)) ||
      voices.find((v) => /ur-pk|urdu/i.test(v.lang)) ||
      voices.find((v) =>
        /female|samantha|karen|victoria|zira|aria|jenny|susan|hazel|google uk english female/i.test(
          v.name
        )
      );
    if (preferredUrduFemale) {
      utterance.voice = preferredUrduFemale;
    }
    utterance.lang = 'ur-PK';
    utterance.pitch = 1.06;
    utterance.rate = 0.94;
    if (onEnded) {
      utterance.onend = () => onEnded();
      utterance.onerror = () => onEnded();
    }
    window.speechSynthesis.speak(utterance);
  } catch {
    onEnded?.();
  }
}

async function tryPlaySrc(src: string, onEnded?: () => void): Promise<void> {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
  }
  const audio = new Audio(src);
  audio.volume = 0.92;
  activeAudio = audio;
  if (onEnded) {
    audio.addEventListener('ended', () => onEnded(), { once: true });
  }
  await audio.play();
}

export async function playWelcomeVoice(
  forceReplay = false,
  onEnded?: () => void
): Promise<'played' | 'blocked'> {
  if (typeof window === 'undefined') return 'blocked';
  if (!forceReplay && autoGreetCompleted) return 'played';

  try {
    await tryPlaySrc('/audio/welcome-umr-ur.wav', onEnded);
    autoGreetCompleted = true;
    return 'played';
  } catch (err) {
    const isAutoplayBlocked =
      err instanceof DOMException &&
      (err.name === 'NotAllowedError' || err.name === 'AbortError');
    if (isAutoplayBlocked && !forceReplay) {
      return 'blocked';
    }

    try {
      await tryPlaySrc('/api/audio/welcome', onEnded);
      autoGreetCompleted = true;
      return 'played';
    } catch (apiErr) {
      const apiBlocked =
        apiErr instanceof DOMException &&
        (apiErr.name === 'NotAllowedError' || apiErr.name === 'AbortError');
      if (apiBlocked && !forceReplay) {
        return 'blocked';
      }
      speakFallbackFemaleWelcome(onEnded);
      autoGreetCompleted = true;
      return 'played';
    }
  }
}

export function stopWelcomeVoice(): void {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
