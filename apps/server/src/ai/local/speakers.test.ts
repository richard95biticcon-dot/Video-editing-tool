import { describe, expect, it } from 'vitest';
import { espeakVoices, macVoices, voiceFor, windowsVoices } from './speakers';

const MAC = `Albert              en_US    # Hello! My name is Albert.
Alice               it_IT    # Ciao! Mi chiamo Alice.
Alva                sv_SE    # Hej! Jag heter Alva.
Aman (English (India)) en_IN    # Hello! My name is Aman.
Amélie              fr_CA    # Bonjour! Je m’appelle Amélie.
Anna                de_DE    # Hallo! Ich heiße Anna.
Ava (Premium)       en_US    # Hello! My name is Ava.
Bad News            en_US    # Hello! My name is Bad News.
Daniel              en_GB    # Hello! My name is Daniel.
Eddy (German (Germany)) de_DE    # Hallo! Ich heiße Eddy.
Eddy (French (France)) fr_FR    # Bonjour! Je m’appelle Eddy.
Joana               pt_PT    # Olá! Chamo-me Joana.
Luciana             pt_BR    # Olá! Meu nome é Luciana.
Majed               ar_001   # مرحبًا! اسمي ماجد.
Nora                nb_NO    # Hei! Jeg heter Nora.
Petra (Enhanced)    de_DE    # Hallo! Ich heiße Petra.
Samantha            en_US    # Hello! My name is Samantha.
Thomas              fr_FR    # Bonjour! Je m’appelle Thomas.
Tingting            zh_CN    # 你好！我叫婷婷。
`;

describe('the voices of a Mac', () => {
  const voices = macVoices(MAC, 'en-US');
  it('are listed with the computer’s own language first and the best ones on top, without the joke voices', () => {
    expect(voices.map((v) => v.id).slice(0, 4)).toEqual(['Ava (Premium)', 'Samantha', 'Daniel', 'Aman (English (India))']);
    expect(voices.filter((v) => v.languages[0].startsWith('de')).map((v) => v.id)).toEqual(['Petra (Enhanced)', 'Anna', 'Eddy (German (Germany))']);
    expect(voices.map((v) => v.name)).not.toContain('Bad News');
    expect(voices).toHaveLength(17);
  });
  it('are told by what they speak', () => {
    const about = (id: string) => voices.find((v) => v.id === id);
    expect(about('Ava (Premium)')).toMatchObject({ provider: 'local', name: 'Ava', about: 'American English, premium', languages: ['en-US'], hello: 'Hello! My name is Ava.' });
    expect(about('Eddy (German (Germany))')).toMatchObject({ name: 'Eddy', about: 'German (Germany)' });
    expect(about('Nora')).toMatchObject({ languages: ['no-NO'] });
  });
  it('read a text in its own language, and leave the computer’s own language to its usual voice', () => {
    expect(voiceFor('Stop scrolling, this is for you.', voices, 'en-US')).toBeUndefined();
    expect(voiceFor('Das ist die letzte Pfanne, die du je brauchst.', voices, 'en-US')).toBe('Petra (Enhanced)');
    expect(voiceFor("C'est la dernière poêle dont vous aurez besoin.", voices, 'en-US')).toBe('Thomas');
    expect(voiceFor('É a última frigideira que você vai precisar.', voices, 'en-US')).toBe('Luciana');
    expect(voiceFor('Stop scrolling, this is for you.', macVoices(MAC, 'de-DE'), 'de-DE')).toBe('Ava (Premium)');
    // Nobody here speaks it.
    expect(voiceFor('Bu, ihtiyacın olan son tava.', voices, 'en-US')).toBeUndefined();
  });
  it('are taken when somebody asks for one that is there', () => {
    expect(voiceFor('Das ist die letzte Pfanne.', voices, 'en-US', { voice: 'Daniel' })).toBe('Daniel');
    expect(voiceFor('Das ist die letzte Pfanne.', voices, 'en-US', { voice: 'Somebody else; rm -rf ~' })).toBe('Petra (Enhanced)');
    expect(voiceFor('4.8 / 5', voices, 'en-US', { language: 'no' })).toBe('Nora');
  });
});

it('reads the lists of Windows and espeak', () => {
  expect(windowsVoices('Microsoft David Desktop|en-US|Male\r\nMicrosoft Hedda Desktop|de-DE|Female\r\n', 'de-DE').map(({ id, name, about }) => [id, name, about])).toEqual([
    ['Microsoft Hedda Desktop', 'Hedda', 'German (Germany), female'], ['Microsoft David Desktop', 'David', 'American English, male'],
  ]);
  const espeak = espeakVoices(`Pty Language       Age/Gender VoiceName          File                 Other Languages
 5  af              --/M      Afrikaans          gmw/af
 5  cmn             --/M      Chinese_(Mandarin,_latin_as_English) sit/cmn              (zh-cmn 5)(zh 5)
 2  en-gb           --/M      English_(Great_Britain) gmw/en               (en 2)
 5  en-us-nyc       --/M      English_(America,_New_York_City) gmw/en-US-nyc
`, 'en');
  expect(espeak.map(({ id, name, languages }) => [id, name, languages[0]])).toEqual([
    ['en-gb', 'English (Great Britain)', 'en-gb'], ['en-us-nyc', 'English (America, New York City)', 'en-us-nyc'], ['af', 'Afrikaans', 'af'], ['cmn', 'Chinese (Mandarin, latin as English)', 'zh'],
  ]);
  expect(voiceFor('这是你需要的最后一个平底锅。', espeak, 'en')).toBe('cmn');
});
