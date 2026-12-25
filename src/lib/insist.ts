/** Whether a request didn't get through at all: there's no connection, or it broke off. Each browser says so in its own words. */
export const isConnectionError = (error: unknown): boolean =>
  /failed to fetch|networkerror|load failed|network connection was lost|fetch failed/i.test((error as { message?: string } | null)?.message ?? "");

/** Saves something, and tries again after 1, 3 and 6 seconds while there's no connection: on the move a phone loses it for
 *  seconds at a time. (Supabase's library does this for reads, never for saves.) Only for what may arrive twice, as a save can get
 *  through and only its answer be lost. */
export async function insist<T extends { error: unknown }>(ask: () => PromiseLike<T>, waits = [1000, 3000, 6000]): Promise<T> {
  for (const wait of waits) {
    const answer = await ask();
    if (!isConnectionError(answer.error)) return answer;
    await new Promise((done) => setTimeout(done, wait));
  }
  return ask();
}
