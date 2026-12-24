import { expect, it } from 'vitest';
import { languageIn } from './language';

const LINES: Record<string, string[]> = {
  en: ['Stop scrolling, this is the last pan you will ever need.', 'I threw out four pans last year.', 'Is it too good to be true?', 'You are cleaning it wrong.'],
  de: ['Hör auf zu scrollen.', 'Ich habe letztes Jahr vier Pfannen weggeworfen.', 'Was ist in so einem Shampoo?', 'Nicht wegwerfen!', 'Größe zählt.', 'Das ist die letzte Pfanne, die du je brauchst.'],
  fr: ['Arrête de scroller.', "J'ai jeté quatre poêles l'année dernière.", "C'est la dernière poêle dont vous aurez besoin.", 'Et si ce n’était pas votre faute ?'],
  es: ['¿Todavía usas esto?', 'Es la última sartén que vas a necesitar.', 'El año pasado tiré cuatro sartenes.'],
  pt: ['É a última frigideira que você vai precisar.', 'No ano passado eu joguei fora quatro panelas.'],
  it: ["L'anno scorso ho buttato quattro padelle.", 'È l’ultima padella che ti serve.', 'Questo non è un trucco.'],
  nl: ['Stop met scrollen.', 'Dit is de laatste pan die je ooit nodig hebt.', 'Vorig jaar heb ik vier pannen weggegooid.'],
  pl: ['Przestań przewijać.', 'To jest ostatnia patelnia, jakiej potrzebujesz.', 'W zeszłym roku wyrzuciłam cztery patelnie.'],
  sv: ['Det här är den sista stekpannan du behöver.', 'Förra året slängde jag fyra stekpannor.'],
  da: ['Det er den sidste pande, du nogensinde får brug for.', 'Sidste år smed jeg fire pander ud af køkkenet.'],
  no: ['Dette er den siste stekepannen du noen gang trenger, og den varer.', 'Jeg kastet fire panner i fjor, hva med deg?'],
  fi: ['Tämä on viimeinen paistinpannu, jonka tarvitset.', 'Heitin viime vuonna pois neljä pannua, mutta en enää, ja se on hyvä.'],
  tr: ['Bu, ihtiyacın olan son tava.', 'Geçen yıl dört tava attım ve çok üzüldüm.'],
  cs: ['Je to poslední pánev, kterou budete potřebovat.', 'Loni jsem vyhodila čtyři pánve.'],
  hu: ['Ez az utolsó serpenyő, amire szükséged van.', 'Tavaly négy serpenyőt dobtam ki.'],
  ro: ['Este ultima tigaie de care ai nevoie.', 'Anul trecut am aruncat patru tigăi și nu mai vreau.'],
  id: ['Ini adalah wajan terakhir yang kamu butuhkan.', 'Tahun lalu saya membuang empat wajan.'],
  vi: ['Đây là chiếc chảo cuối cùng bạn cần.', 'Năm ngoái tôi đã vứt bốn cái chảo.'],
  tl: ['Ito na ang huling kawali na kailangan mo.', 'Itinapon ko ang apat na kawali noong isang taon.'],
  ja: ['これが最後のフライパンです。', 'Fig & Cedarのキャンドル'], ko: ['당신이 필요로 하는 마지막 프라이팬입니다.'], zh: ['这是你需要的最后一个平底锅。'],
  ru: ['Это последняя сковорода, которая вам нужна.'], uk: ['Це остання сковорода, яка вам потрібна, і вона служить довго.'], el: ['Είναι το τελευταίο τηγάνι που θα χρειαστείς.'],
  he: ['זו המחבת האחרונה שתצטרכו.'], ar: ['هذه آخر مقلاة ستحتاجها.'], hi: ['यह आखिरी पैन है जिसकी आपको जरूरत होगी।'], th: ['นี่คือกระทะใบสุดท้ายที่คุณต้องการ'],
};

it.each(Object.entries(LINES))('knows %s from a single line', (code, lines) => {
  expect(lines.map((line) => [line, languageIn(line)])).toEqual(lines.map((line) => [line, code]));
});

it('says nothing where nothing tells', () => {
  expect(['', '4.8 / 5', 'Fig & Cedar', 'Stop scrolling.', '50% 🎁'].map(languageIn)).toEqual([null, null, null, null, null]);
});

it('is not led astray by a foreign word', () => {
  expect(languageIn('Our new café in 京都 is open, and you are invited.')).toBe('en');
  expect(languageIn('Unser neues Café in 京都 ist offen, und du bist eingeladen.')).toBe('de');
});
