/** The sentence that tells viewers openly what was made with AI, in the language of the video, and whether one is there already. */
import type { Context } from './context';

interface Wording {
  /** The short name of AI, which counts in capitals only: "ai" is "to the" in Italian. */
  short?: string;
  /** Its long name, or what else people call it. */
  long?: string;
  /** How words for "made" and "generated" begin, or what else only an open sentence says. */
  made: string;
  person: string;
  voice: string;
  both: string;
}

const WORDING: Record<string, Wording> = {
  es: { short: 'IA', long: 'inteligencia artificial', made: 'crea|cread|hech|gener', person: 'La persona de este video fue creada con IA.', voice: 'La voz de este video fue creada con IA.', both: 'La persona y la voz de este video fueron creadas con IA.' },
  fr: { short: 'IA', long: 'intelligence artificielle', made: 'cré|génér|réalis|fait', person: "La personne dans cette vidéo a été créée avec l'IA.", voice: "La voix dans cette vidéo a été créée avec l'IA.", both: "La personne et la voix dans cette vidéo ont été créées avec l'IA." },
  de: { short: 'KI', long: 'künstliche\\p{L}* intelligenz', made: 'erstell|generier|erzeug|gemacht|stimme|person', person: 'Die Person in diesem Video wurde mit KI erstellt.', voice: 'Die Stimme in diesem Video wurde mit KI erstellt.', both: 'Die Person und die Stimme in diesem Video wurden mit KI erstellt.' },
  pt: { short: 'IA', long: 'inteligência artificial', made: 'cria|feit|gerad', person: 'A pessoa neste vídeo foi criada com IA.', voice: 'A voz neste vídeo foi criada com IA.', both: 'A pessoa e a voz neste vídeo foram criadas com IA.' },
  it: { short: 'IA', long: 'intelligenza artificiale', made: 'crea|gener|realizz|fatt', person: "La persona in questo video è stata creata con l'IA.", voice: "La voce in questo video è stata creata con l'IA.", both: "La persona e la voce in questo video sono state create con l'IA." },
  nl: { short: 'AI', long: 'kunstmatige intelligentie', made: 'gemaakt|gegenereerd|gecreëerd|stem', person: 'De persoon in deze video is gemaakt met AI.', voice: 'De stem in deze video is gemaakt met AI.', both: 'De persoon en de stem in deze video zijn gemaakt met AI.' },
  pl: { short: 'AI|SI', long: 'sztuczn\\p{L}+ inteligencj\\p{L}+', made: 'stworz|wygener|utworz', person: 'Osoba w tym filmie została stworzona przez AI.', voice: 'Głos w tym filmie został stworzony przez AI.', both: 'Osoba i głos w tym filmie zostały stworzone przez AI.' },
  sv: { short: 'AI', long: 'artificiell intelligens', made: 'skapa|gjord|gener|röst', person: 'Personen i den här videon är skapad med AI.', voice: 'Rösten i den här videon är skapad med AI.', both: 'Personen och rösten i den här videon är skapade med AI.' },
  da: { short: 'AI', long: 'kunstig intelligens', made: 'skab|lavet|gener|stemme', person: 'Personen i denne video er skabt med AI.', voice: 'Stemmen i denne video er skabt med AI.', both: 'Personen og stemmen i denne video er skabt med AI.' },
  no: { short: 'KI|AI', long: 'kunstig intelligens', made: 'lag|skap|gener|stemme', person: 'Personen i denne videoen er laget med KI.', voice: 'Stemmen i denne videoen er laget med KI.', both: 'Personen og stemmen i denne videoen er laget med KI.' },
  fi: { long: 'tekoäly\\p{L}*', made: 'luo|teh|tuot', person: 'Tämän videon henkilö on luotu tekoälyllä.', voice: 'Tämän videon ääni on luotu tekoälyllä.', both: 'Tämän videon henkilö ja ääni on luotu tekoälyllä.' },
  cs: { short: 'AI', long: 'uměl\\p{L}+ inteligenc\\p{L}+', made: 'vytvoř|generov', person: 'Osoba v tomto videu byla vytvořena pomocí AI.', voice: 'Hlas v tomto videu byl vytvořen pomocí AI.', both: 'Osoba a hlas v tomto videu byly vytvořeny pomocí AI.' },
  ro: { short: 'AI|IA', long: 'inteligenț\\p{L}+ artificial\\p{L}+', made: 'crea|gener|realiz', person: 'Persoana din acest videoclip a fost creată cu AI.', voice: 'Vocea din acest videoclip a fost creată cu AI.', both: 'Persoana și vocea din acest videoclip au fost create cu AI.' },
  hu: { short: 'MI|AI', long: 'mesterséges intelligenci\\p{L}+', made: 'készü|gener|létrehoz', person: 'A videóban látható személy mesterséges intelligenciával készült.', voice: 'A videóban hallható hang mesterséges intelligenciával készült.', both: 'A videóban látható személy és a hang mesterséges intelligenciával készült.' },
  el: { short: 'AI', long: 'τεχνητή\\p{L}* νοημοσύνη\\p{L}*', made: 'δημιουργ|φτιαγμ|παρ[αή]', person: 'Το πρόσωπο σε αυτό το βίντεο δημιουργήθηκε με τεχνητή νοημοσύνη.', voice: 'Η φωνή σε αυτό το βίντεο δημιουργήθηκε με τεχνητή νοημοσύνη.', both: 'Το πρόσωπο και η φωνή σε αυτό το βίντεο δημιουργήθηκαν με τεχνητή νοημοσύνη.' },
  tr: { short: 'YZ|AI', long: 'yapay zek[âa]', made: 'oluştur|üret|yapıl', person: 'Bu videodaki kişi yapay zekâ ile oluşturuldu.', voice: 'Bu videodaki ses yapay zekâ ile oluşturuldu.', both: 'Bu videodaki kişi ve ses yapay zekâ ile oluşturuldu.' },
  uk: { short: 'ШІ', long: 'штучн\\p{L}+ інтелект\\p{L}*', made: 'створ|згенер', person: 'Людину в цьому відео створено за допомогою ШІ.', voice: 'Голос у цьому відео створено за допомогою ШІ.', both: 'Людину й голос у цьому відео створено за допомогою ШІ.' },
  ru: { short: 'ИИ', long: 'искусственн\\p{L}+ интеллект\\p{L}*', made: 'созда|сгенер|сдела', person: 'Человек в этом видео создан с помощью ИИ.', voice: 'Голос в этом видео создан с помощью ИИ.', both: 'Человек и голос в этом видео созданы с помощью ИИ.' },
  ar: { long: 'الذكاء الاصطناعي|بالذكاء الاصطناعي', made: 'إنشا|انشا|تولي|مولد|صنع', person: 'الشخص في هذا الفيديو تم إنشاؤه بالذكاء الاصطناعي.', voice: 'الصوت في هذا الفيديو تم إنشاؤه بالذكاء الاصطناعي.', both: 'الشخص والصوت في هذا الفيديو تم إنشاؤهما بالذكاء الاصطناعي.' },
  he: { short: 'AI', long: 'בינה מלאכותית', made: 'נוצר|יוצר|הופק', person: 'האדם בסרטון הזה נוצר בעזרת בינה מלאכותית.', voice: 'הקול בסרטון הזה נוצר בעזרת בינה מלאכותית.', both: 'האדם והקול בסרטון הזה נוצרו בעזרת בינה מלאכותית.' },
  fa: { long: 'هوش مصنوعی', made: 'ساخته|تولید|ایجاد', person: 'شخص حاضر در این ویدیو با هوش مصنوعی ساخته شده است.', voice: 'صدای این ویدیو با هوش مصنوعی ساخته شده است.', both: 'شخص و صدای این ویدیو با هوش مصنوعی ساخته شده‌اند.' },
  hi: { short: 'AI', long: 'एआई|कृत्रिम बुद्धिमत्ता', made: 'बना|तैयार|जनरेट', person: 'इस वीडियो में दिख रहा व्यक्ति AI से बनाया गया है।', voice: 'इस वीडियो की आवाज़ AI से बनाई गई है।', both: 'इस वीडियो में दिख रहा व्यक्ति और आवाज़ AI से बनाए गए हैं।' },
  ur: { short: 'AI', long: 'مصنوعی ذہانت', made: 'بنا|تیار', person: 'اس ویڈیو میں موجود شخص AI سے بنایا گیا ہے۔', voice: 'اس ویڈیو کی آواز AI سے بنائی گئی ہے۔', both: 'اس ویڈیو میں موجود شخص اور آواز AI سے بنائے گئے ہیں۔' },
  bn: { short: 'AI', long: 'এআই|কৃত্রিম বুদ্ধিমত্তা', made: 'তৈরি', person: 'এই ভিডিওর ব্যক্তিকে AI দিয়ে তৈরি করা হয়েছে।', voice: 'এই ভিডিওর কণ্ঠ AI দিয়ে তৈরি করা হয়েছে।', both: 'এই ভিডিওর ব্যক্তি ও কণ্ঠ AI দিয়ে তৈরি করা হয়েছে।' },
  ta: { short: 'AI', long: 'செயற்கை நுண்ணறிவு', made: 'உருவா', person: 'இந்த வீடியோவில் உள்ள நபர் AI மூலம் உருவாக்கப்பட்டவர்.', voice: 'இந்த வீடியோவில் உள்ள குரல் AI மூலம் உருவாக்கப்பட்டது.', both: 'இந்த வீடியோவில் உள்ள நபரும் குரலும் AI மூலம் உருவாக்கப்பட்டவை.' },
  te: { short: 'AI', long: 'కృత్రిమ మేధ', made: 'రూపొంద|తయారు|సృష్టి', person: 'ఈ వీడియోలోని వ్యక్తిని AIతో రూపొందించారు.', voice: 'ఈ వీడియోలోని గొంతును AIతో రూపొందించారు.', both: 'ఈ వీడియోలోని వ్యక్తిని, గొంతును AIతో రూపొందించారు.' },
  id: { short: 'AI', long: 'kecerdasan buatan', made: 'dibuat|dihasilkan|buatan', person: 'Orang dalam video ini dibuat dengan AI.', voice: 'Suara dalam video ini dibuat dengan AI.', both: 'Orang dan suara dalam video ini dibuat dengan AI.' },
  ms: { short: 'AI', long: 'kecerdasan buatan', made: 'dibuat|dihasilkan|dijana', person: 'Orang dalam video ini dihasilkan dengan AI.', voice: 'Suara dalam video ini dihasilkan dengan AI.', both: 'Orang dan suara dalam video ini dihasilkan dengan AI.' },
  vi: { short: 'AI', long: 'trí tuệ nhân tạo', made: 'được tạo|tạo ra|tạo bằng', person: 'Người trong video này được tạo bằng AI.', voice: 'Giọng nói trong video này được tạo bằng AI.', both: 'Người và giọng nói trong video này được tạo bằng AI.' },
  th: { short: 'AI', long: 'ปัญญาประดิษฐ์|เอไอ', made: 'สร้าง|ผลิต', person: 'บุคคลในวิดีโอนี้สร้างด้วย AI', voice: 'เสียงในวิดีโอนี้สร้างด้วย AI', both: 'บุคคลและเสียงในวิดีโอนี้สร้างด้วย AI' },
  tl: { short: 'AI', long: 'artificial intelligence', made: 'ginawa|nilikha|gawa', person: 'Ang tao sa video na ito ay ginawa gamit ang AI.', voice: 'Ang boses sa video na ito ay ginawa gamit ang AI.', both: 'Ang tao at boses sa video na ito ay ginawa gamit ang AI.' },
  ja: { short: 'AI', long: '人工知能', made: '作成|生成|制作|合成', person: 'この動画の人物はAIで作成されています。', voice: 'この動画の音声はAIで作成されています。', both: 'この動画の人物と音声はAIで作成されています。' },
  ko: { short: 'AI', long: '인공지능', made: '제작|생성|만들|합성', person: '이 영상의 인물은 AI로 제작되었습니다.', voice: '이 영상의 목소리는 AI로 제작되었습니다.', both: '이 영상의 인물과 목소리는 AI로 제작되었습니다.' },
  zh: { short: 'AI', long: '人工智能', made: '生成|制作|合成|创建', person: '本视频中的人物由AI生成。', voice: '本视频中的声音由AI生成。', both: '本视频中的人物和声音由AI生成。' },
};

const IN_ENGLISH = /\b(?:made|created|generated|voiced|produced)\s+(?:with|by|using)\s+(?:ai|artificial intelligence)\b|\bai[- ](?:generated|made|created|voice|actor|actress|presenter|person|avatar|model|video)\b|\b(?:virtual|digital|synthetic)\s+(?:presenter|person|human|actor|model|voice)\b/i;

const base = (code: string): string => code.toLowerCase().split(/[-_]/)[0]!.replace(/^(?:nb|nn)$/, 'no').replace(/^fil$/, 'tl');

/** The language people hear: a translation has its own, else it is the one most is said in. English when nobody knows. */
export function languageOf({ seq, words, transcripts }: Pick<Context, 'seq' | 'words' | 'transcripts'>): string {
  if (seq.language) return base(seq.language);
  const said = new Map<string, number>();
  for (const { assetId } of words) {
    const code = base(transcripts[assetId]?.language ?? '');
    if (code) said.set(code, (said.get(code) ?? 0) + 1);
  }
  return [...said].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'en';
}

export function openSentence(language: string, { person, voice }: { person: boolean; voice: boolean }): string {
  const say = WORDING[language];
  if (say) return person ? (voice ? say.both : say.person) : say.voice;
  return person ? `The person in this video was made with AI${voice ? ', and so was the voice' : ''}.` : 'The voice in this video was made with AI.';
}

/** Japanese, Thai and others write no blank between a word and the next. */
const LETTER = '[\\p{Script=Latin}\\p{Script=Cyrillic}]';

/** Whether a text says openly that something was made with AI. English is understood everywhere. */
export function saysSo(text: string, language: string): boolean {
  if (IN_ENGLISH.test(text)) return true;
  const { short, long, made } = WORDING[language] ?? {};
  const named = (short && new RegExp(`(?<!${LETTER})(?:${short})(?!${LETTER})`, 'u').test(text)) || (long && new RegExp(long, 'iu').test(text));
  return !!named && new RegExp(made!, 'iu').test(text);
}
