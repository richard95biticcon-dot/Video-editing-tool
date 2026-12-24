import { describe, expect, it } from 'vitest';
import { retimeWords } from './captions';
import { countWords, lengthInLetters, spaced, withoutSpaces } from './unspaced';

/** One sentence as somebody would say it in five languages. */
const PAN = {
  English: 'This pan needs no oil, wipes clean in seconds and still looks new after ten years of eggs every morning',
  Chinese: '这款煎锅无需放油，几秒钟就能擦干净，每天早上煎鸡蛋，用了十年看起来依然像新的一样',
  Japanese: 'このフライパンは油がいりません。数秒できれいに拭き取れて、毎朝卵を焼いても十年後もまだ新品のように見えます',
  Thai: 'กระทะใบนี้ไม่ต้องใช้น้ำมันเช็ดสะอาดได้ในไม่กี่วินาทีและยังดูใหม่หลังจากทอดไข่ทุกเช้ามาสิบปี',
  Korean: '이 프라이팬은 기름이 필요 없고 몇 초면 깨끗이 닦이며 매일 아침 달걀을 부쳐도 십 년이 지나도 새것 같습니다',
};

describe('scripts without spaces between words', () => {
  it('are cut into words, each with the signs that belong to it', () => {
    for (const text of [PAN.Chinese, PAN.Japanese, PAN.Thai, '他说「你好」，然后走了。', '「朝の時間」が変わりました。']) {
      const words = withoutSpaces(text);
      expect(words.join('')).toBe(text);
      expect(words.length, text).toBeGreaterThan(4);
      for (const word of words) expect(word, text).toMatch(/^[「(]?[\p{L}\p{N}][^「(]*$/u);
    }
    expect(withoutSpaces('non-stick,')).toEqual(['non-stick,']);
    expect(withoutSpaces('。')).toEqual(['。']);
  });

  it('have about as many words as the same sentence elsewhere', () => {
    expect(countWords(PAN.English)).toBe(20);
    for (const [language, text] of Object.entries(PAN)) expect(Math.abs(countWords(text) - 20), language).toBeLessThanOrEqual(6);
    // With spaces put in between, or beside other letters and numbers, it is the same text.
    expect(countWords(withoutSpaces(PAN.Chinese).join(' '))).toBe(countWords(PAN.Chinese));
    expect([countWords('iPhone用ケース 3個'), countWords('的'), countWords('Wait – what?'), countWords(' … ')]).toEqual([5, 1, 2, 0]);
  });

  it('are set without a space, also after the signs they have for a comma and a full stop', () => {
    expect([spaced('hello', 'you'), spaced('朝', 'の'), spaced('朝', 'serum'), spaced('変わりました。', '朝'), spaced('スーパー', 'で'), spaced('人々', 'が')]).toEqual([true, false, true, false, false, false]);
  });

  it('take as much room as their signs do', () => {
    expect([lengthInLetters('frying pan'), lengthInLetters('煎锅'), lengthInLetters('ที่นี่')]).toEqual([10, 4, 2]);
  });

  it('keep the times of their words when a caption is typed anew in one go', () => {
    const words = ['今天', '天气', '很好'].map((text, i) => ({ text, start: i, end: i + 0.9, ref: `talk:${i}` }));
    expect(retimeWords(words, '今天天气真好')).toEqual([words[0], words[1], { ...words[2], text: expect.stringContaining('好') }]);
    // What was heard as one word stays one, however else it could be cut.
    const pan = [{ text: '不粘煎锅', start: 0, end: 1 }, { text: '很好', start: 1, end: 2 }];
    expect(retimeWords(pan, '不粘煎锅 真好')[0]).toEqual(pan[0]);
  });
});
