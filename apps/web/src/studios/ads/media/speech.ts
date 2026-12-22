/** The computer's own voice, for hearing a line before paying for one. */

export const canSpeak = (): boolean => typeof speechSynthesis !== 'undefined';

/** Speaks at about the pace of the chosen voice. Returns the way to stop it. */
export function speak(text: string, speed = 1, onEnd?: () => void): () => void {
  if (!canSpeak() || !text.trim()) return () => {};
  speechSynthesis.cancel();
  const line = new SpeechSynthesisUtterance(text);
  line.rate = Math.min(1.4, 1.05 * speed);
  if (onEnd) line.onend = line.onerror = () => onEnd();
  speechSynthesis.speak(line);
  return () => speechSynthesis.cancel();
}
