/** Which language a text is written in, told from its letters and its most common words. */

/** Alphabets that belong to one language, or to one far more than to the others. The narrower ones stand first. */
const ALPHABETS: [code: string, letters: RegExp][] = [
  ['ja', /[\p{Script=Hiragana}\p{Script=Katakana}]/gu], ['ko', /\p{Script=Hangul}/gu], ['zh', /\p{Script=Han}/gu],
  ['uk', /[іїєґ]/giu], ['ru', /\p{Script=Cyrillic}/gu], ['el', /\p{Script=Greek}/gu], ['he', /\p{Script=Hebrew}/gu],
  ['ur', /[ٹڈڑںے]/gu], ['fa', /[پچژگ]/gu], ['ar', /\p{Script=Arabic}/gu],
  ['hi', /\p{Script=Devanagari}/gu], ['bn', /\p{Script=Bengali}/gu], ['ta', /\p{Script=Tamil}/gu], ['te', /\p{Script=Telugu}/gu], ['th', /\p{Script=Thai}/gu],
];

/** What nearly every sentence has, and letters that hardly another language uses. */
const WORDS: [code: string, common: string, letters?: RegExp][] = [
  ['en', 'the and you your is it this that for with of to in not my we are was have what just how i so on at be can do but if from they our get me no all more an or out up now than then will only one who why when by has had were its about nothing never ever every'],
  ['es', 'el la los las y es no tu tus su con para un una que en de del por más esto esta este está lo se mi me te al como pero muy sin sus ya todo cuando yo nuestro son hay fue ser hace uno dos nunca ahora', /[ñ¿¡]/],
  ['pt', 'o os as e é não você seu sua com para um uma que em de do da dos das por mais isso este esta está se no na meu minha eu mas muito sem ao como tem ele são foi ser vocês eles ela ano nunca', /[ãõ]/],
  ['fr', 'le la les et est pas vous votre vos je nous avec pour un une des du que qui dans ce cette ces il elle sur plus mon ma mes ton ta tes tu au aux ne se ça sans mais ou très tout qu j ai de en', /[œêûîëï]/],
  ['de', 'der die das und ist nicht du dein deine deinen ich wir mit für ein eine einen einem auf dem den es so wie was hat sie ihr von zu im in aus aber auch noch nur mein meine kein keine wenn dann mehr jetzt endlich hier bei schon sind zum zur habe haben nie wieder', /ß/],
  ['it', 'il lo la i gli e è non tu tuo tua con per un una che di in questo questa si mi sono più ma del della dei al come ti ci nel senza anche ho hai molto le ha stato ogni due mai'],
  ['nl', 'de het een en is niet je jouw jij ik met voor van dat die dit op wij we zijn maar ook nog aan te naar heb heeft bij als er uit mijn geen meer nu hoe wat in'],
  ['pl', 'i w nie się na z to jest do że jak twój twoja twoje ale dla co po od tak mi mnie ten ta tylko już jestem są czy przez mój bez ma był było jej nigdy', /[ąęłśżźćń]/],
  ['sv', 'och är inte du din ditt det den en ett med för på som att jag vi har av till så kan om men de dig mig min bara nu vad hur från när utan här förra år'],
  ['da', 'og er ikke du din dit det den en et med for på som at jeg vi har af til så kan om men de dig mig min kun nu hvad hvordan fra når uden bare dette nogen sidste', /[æø]/],
  ['no', 'og er ikke du din ditt det den en et med for på som at jeg vi har av til så kan om men de deg meg min bare nå hva hvordan fra når uten dette noen siste', /[æø]/],
  ['fi', 'ja on ei se että sinun tämä tämän kun niin mutta ovat oli sinä minä minun myös vain nyt joka kuin mitä olen voit ne hän'],
  ['tr', 've bir bu için ile değil sen senin çok ne da de mi ben daha var yok ama gibi o her şey artık kadar en', /[ğış]/],
  ['cs', 'a je se na v to že s z do jak pro ale tak si tvůj tvoje už jsem jsou co by ten ta mi o po bez nebo není jen', /[řůě]/],
  ['hu', 'a az és egy nem hogy ez van meg is de csak már mint el ha te én mi vagy még ki minden most nagyon', /[őű]/],
  ['ro', 'și este nu un o cu pentru pe în de la că mai ce tu eu din care tău ta sunt dar fi se acest această foarte fără', /[șțăţ]/],
  ['id', 'yang dan di ini itu untuk dengan tidak anda kamu dari ke adalah saya aku bisa akan kami lebih sudah juga ada tanpa lalu lagi satu semua'],
  ['vi', 'và của là không bạn cho có một này với được trong người tôi đã những các khi đến như', /[ơưđạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/],
  ['tl', 'ang ng sa mga na ay ko mo ito at hindi para ka ako kung lang may po natin'],
];
/** A word that several languages know says less about each of them. */
const TELLS = new Map<string, Map<string, number>>();
for (const [code, common] of WORDS) for (const word of new Set(common.split(' '))) TELLS.set(word, (TELLS.get(word) ?? new Map<string, number>()).set(code, 0));
for (const known of TELLS.values()) for (const code of known.keys()) known.set(code, 1 / known.size);

/** More than this says nothing new. Letters. */
const ENOUGH = 4000;

/** A code such as "de", or null when the text is too short or could be several. */
export function languageIn(text: string): string | null {
  const read = text.slice(0, ENOUGH).toLowerCase();
  const letters = read.match(/\p{L}/gu)?.length ?? 0;
  const foreign = read.match(/[^\P{L}\p{Script=Latin}]/gu)?.length ?? 0;
  // A brand in Latin letters is part of many a Japanese line, and a single foreign word of many an English one.
  if (foreign > 0.3 * letters) return ALPHABETS.find(([, own]) => (read.match(own)?.length ?? 0) > 0.03 * foreign)?.[0] ?? null;
  const points = new Map<string, number>();
  const give = (code: string, more: number) => points.set(code, (points.get(code) ?? 0) + more);
  for (const word of read.match(/\p{L}+/gu) ?? []) {
    TELLS.get(word)?.forEach((more, code) => give(code, more));
    for (const [code, , own] of WORDS) if (own?.test(word)) give(code, 1);
  }
  const [best, next] = [...points].sort(([, a], [, b]) => b - a);
  return best && best[1] >= 0.9 && best[1] > 1.15 * (next?.[1] ?? 0) ? best[0] : null;
}
