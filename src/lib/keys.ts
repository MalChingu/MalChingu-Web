/** Whether a key press is Enter to send. On a Chinese, Japanese or Korean keyboard Enter also picks the character being
 *  written, and that one isn't (Safari reports it only by its key code, 229). */
export const isEnter = (e: { key: string; keyCode: number; nativeEvent?: { isComposing: boolean }; isComposing?: boolean }) =>
  e.key === "Enter" && !(e.nativeEvent?.isComposing ?? e.isComposing) && e.keyCode !== 229;
