// Suites: voice, learning
// Which of the device's voices reads a language.
import { afterEach, expect, it, vi } from "vitest";
import { bestVoice } from "../../lib/speech";

const voice = (name: string, lang: string, localService = true) => ({ name, lang, localService, default: false });
const best = (lang: string, ...voices: ReturnType<typeof voice>[]) => {
  vi.stubGlobal("window", { speechSynthesis: { getVoices: () => voices } });
  return bestVoice(lang)?.name ?? null;
};
afterEach(() => vi.unstubAllGlobals());

it("takes a voice from where the words are from: Latin America for Spanish, the United States for English", () => {
  expect(best("es", voice("Mónica (Premium)", "es-ES"), voice("Paulina", "es-MX"))).toBe("Paulina");
  expect(best("es", voice("Mónica", "es-ES"), voice("Diego", "es-AR"))).toBe("Diego");
  expect(best("es", voice("Mónica", "es-ES"))).toBe("Mónica");
  expect(best("en", voice("Daniel (Enhanced)", "en-GB"), voice("Samantha", "en-US"))).toBe("Samantha");
});
it("takes the better voice of a place, and Apple's joke voices last", () => {
  expect(best("en", voice("Albert", "en-US"), voice("Samantha", "en-US"), voice("Ava (Premium)", "en-US"))).toBe("Ava (Premium)");
  expect(best("en", voice("Eddy (English (US))", "en-US"), voice("Daniel", "en-GB"))).toBe("Daniel");
  expect(best("ko", voice("Yuna", "ko-KR"), voice("Google 한국의", "ko-KR", false))).toBe("Google 한국의");
});
it("doesn't read Simplified Chinese with a voice for Traditional Chinese, nor anything with another language's", () => {
  expect(best("zh-Hans", voice("Meijia", "zh-TW"), voice("Sinji", "zh-HK"))).toBeNull();
  expect(best("zh-Hans", voice("Meijia", "zh-TW"), voice("Tingting", "zh_CN"))).toBe("Tingting");
  expect(best("ja", voice("Yuna", "ko-KR"))).toBeNull();
});
