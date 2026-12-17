// Rule-based understanding of one wage-diary sentence, in Hindi, Hinglish or English.
// It only turns text into the parser JSON (PRD section 6). It never calculates balances or saves anything.
// Anything unclear becomes CLARIFY, so the worker is asked instead of the app guessing.
import { diaryDate } from '../../../supabase/functions/_shared/diaryDates.ts';
import { unknownCommand, voiceCommand, type VoiceCommand } from '../../../supabase/functions/_shared/voiceCommand.ts';
import { nameKey } from './voiceEntry.ts';
import { parsePaise } from './demoLedger.ts';

type Intent = VoiceCommand['intent'];
type Options = { today?: string; employers?: { name: string; archived?: boolean }[] };

/** Lower case, nukta removed, chandrabindu as anusvara, Devanagari and Kannada digits as ASCII. */
export function normalizeWord(word: string): string {
  return word.normalize('NFD').replace(/[\u093C\u0CBC]/g, '').normalize('NFC')
    .replace(/\u0901/g, '\u0902').replace(/\u0C81/g, '\u0C82')
    .replace(/[\u200C\u200D]/g, '')
    .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x966))
    .replace(/[೦-೯]/g, (digit) => String(digit.charCodeAt(0) - 0xCE6))
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x9E6))
    .replace(/[௦-௯]/g, (digit) => String(digit.charCodeAt(0) - 0xBE6))
    .replace(/[౦-౯]/g, (digit) => String(digit.charCodeAt(0) - 0xC66))
    .replace(/[\u0A66-\u0A6F\u0AE6-\u0AEF\u0B66-\u0B6F]/g, (digit) => String((digit.charCodeAt(0) & 0x7F) - 0x66))
    .toLowerCase();
}

function tokenize(text: string): string[] {
  return text.normalize('NFC')
    .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x966))
    .replace(/[೦-೯]/g, (digit) => String(digit.charCodeAt(0) - 0xCE6))
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x9E6))
    .replace(/[௦-௯]/g, (digit) => String(digit.charCodeAt(0) - 0xBE6))
    .replace(/[౦-౯]/g, (digit) => String(digit.charCodeAt(0) - 0xC66))
    .replace(/[\u0A66-\u0A6F\u0AE6-\u0AEF\u0B66-\u0B6F]/g, (digit) => String((digit.charCodeAt(0) & 0x7F) - 0x66))
    // Kannada writes "ರಮೇಶ್‌ನಿಂದ" with a zero-width joiner between a name and its suffix: split them.
    .replace(/[\u200C\u200D]/g, ' ')
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/₹/g, ' ')
    .replace(/(\p{L})['’]s\b/gu, '$1')
    .replace(/(\d)(?=[^\d\s.])/g, '$1 ')
    .replace(/([^\d\s.])(?=\d)/g, '$1 ')
    .replace(/[।॥,!?;:]/g, ' | ')
    .replace(/\.(?!\d)|(?<!\d)\./g, ' | ')
    .replace(/["“”‘’'()[\]{}\-–—/]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

const words = (list: string) => new Set(list.trim().split(/\s+/).map(normalizeWord));

// ---------- Numbers ----------

const hindiNumbers = `एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस
  इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस
  अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन
  तिरेपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर
  इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी
  छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानबे बानबे तिरानबे चौरानबे पंचानबे छियानबे सत्तानबे अट्ठानबे निन्यानबे`;
const englishNumbers = `one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen
  seventeen eighteen nineteen`;
// Kannada 1-19, tens, and the fused hundreds (ಐನೂರು = 500) speakers use.
const kannadaNumbers: Record<string, number> = {
  ಒಂದು: 1, ಎರಡು: 2, ಮೂರು: 3, ನಾಲ್ಕು: 4, ಐದು: 5, ಆರು: 6, ಏಳು: 7, ಎಂಟು: 8, ಒಂಬತ್ತು: 9, ಹತ್ತು: 10,
  ಹನ್ನೊಂದು: 11, ಹನ್ನೆರಡು: 12, ಹದಿಮೂರು: 13, ಹದಿನಾಲ್ಕು: 14, ಹದಿನೈದು: 15, ಹದಿನಾರು: 16, ಹದಿನೇಳು: 17, ಹದಿನೆಂಟು: 18,
  ಹತ್ತೊಂಬತ್ತು: 19, ಇಪ್ಪತ್ತು: 20, ಇಪ್ಪತ್ತೈದು: 25, ಮೂವತ್ತು: 30, ನಲವತ್ತು: 40, ಐವತ್ತು: 50, ಅರವತ್ತು: 60, ಎಪ್ಪತ್ತು: 70,
  ಎಂಬತ್ತು: 80, ತೊಂಬತ್ತು: 90, ಇನ್ನೂರು: 200, ಮುನ್ನೂರು: 300, ನಾನೂರು: 400, ಐನೂರು: 500, ಆರುನೂರು: 600, ಏಳುನೂರು: 700,
  ಎಂಟುನೂರು: 800, ಒಂಬೈನೂರು: 900,
};
const smallNumbers = new Map<string, number>([
  ...Object.entries(kannadaNumbers).map(([word, value]): [string, number] => [normalizeWord(word), value]),
  ...hindiNumbers.trim().split(/\s+/).map((word, index): [string, number] => [normalizeWord(word), index + 1]),
  ...englishNumbers.trim().split(/\s+/).map((word, index): [string, number] => [word, index + 1]),
  ...['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
    .map((word, index): [string, number] => [word, (index + 2) * 10]),
  ...Object.entries({
    छः: 6, छे: 6, पांच: 5, ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, chhah: 6,
    saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, das: 10, bees: 20, bis: 20, tees: 30, chalis: 40, pachas: 50, pachaas: 50,
    saath: 60, sattar: 70, assi: 80, nabbe: 90,
  }).map(([word, value]): [string, number] => [normalizeWord(word), value]),
]);
// Values in hundredths of a unit, so ढाई (2.5) and साढ़े (+0.5) stay exact integers.
const fractions = new Map([...words('डेढ़ dedh dedhh ಒಂದೂವರೆ')].map((word) => [word, 150] as [string, number])
  .concat([...words('ढाई dhai dhaai ಎರಡೂವರೆ')].map((word) => [word, 250] as [string, number]))
  .concat(Object.entries({ ಮೂರೂವರೆ: 350, ನಾಲ್ಕೂವರೆ: 450, ಐದೂವರೆ: 550 }).map(([word, value]) => [normalizeWord(word), value] as [string, number])));
const modifiers = new Map<string, number>([
  ...[...words('साढ़े sadhe saadhe saade')].map((word): [string, number] => [word, 50]),
  ...[...words('सवा sava sawa')].map((word): [string, number] => [word, 25]),
  ...[...words('पौने paune pone')].map((word): [string, number] => [word, -25]),
]);
const hundred = words('सौ sau so hundred ನೂರು');
const thousand = words('हज़ार हजार hazar hazaar hajar hajaar thousand ಸಾವಿರ ಸಾವಿರದ ಸಾವಿರ');
const lakh = words('लाख lakh lac lakhs ಲಕ್ಷ');
const currency = words('रुपये रुपए रूपये रूपए रुपया रुपयों rupees rupee rupaye rupaiye rupay rs ₹ ರೂಪಾಯಿ ರೂಪಾಯಿಗಳು ರೂಪಾಯಿಯನ್ನು ರೂ');
// Hours, for overtime said in hours ("आज 2 घंटे ओवरटाइम"). Never money.
const hourWords = words(`घंटे घंटा घण्टे घण्टा ghante ghanta hour hours hr hrs ಗಂಟೆ ಗಂಟೆಗಳು ಗಂಟೆಗಳ மணி மணிநேரம் గంటలు గంట
  तास ঘণ্টা ঘন্টা`);
const notMoney = new Set([...words('दिन दिनों din day days घंटे घंटा ghante hours hour बजे baje ದಿನ ದಿನಗಳು ದಿನದ ಗಂಟೆ ಗಂಟೆಗೆ'), ...hourWords]);
const dayOfMonth = words('तारीख तारीख़ tarikh tareekh date ತಾರೀಖು ತಾರೀಕು ದಿನಾಂಕ');

const isDigits = (token: string) => /^\d+(?:\.\d+)?$/.test(token);
const isNumberWord = (token: string) => isDigits(token) || smallNumbers.has(token) || fractions.has(token)
  || modifiers.has(token) || hundred.has(token) || thousand.has(token) || lakh.has(token);

type NumberPhrase = { start: number; end: number; paise: number };

/** Reads number phrases such as "800", "आठ सौ", "साढ़े तीन सौ", "two thousand five hundred". Amounts in paise. */
function numberPhrases(tokens: string[]): NumberPhrase[] {
  const phrases: NumberPhrase[] = [];
  for (let index = 0; index < tokens.length; index++) {
    if (!isNumberWord(tokens[index])) continue;
    const start = index;
    let total = 0;
    let current = 0;
    let modifier = 0;
    let valid = true;
    for (; index < tokens.length && isNumberWord(tokens[index]); index++) {
      const token = tokens[index];
      if (isDigits(token)) {
        const paise = parsePaise(token);
        if (paise === null) valid = false;
        else current += paise + modifier * 100;
        modifier = 0;
      } else if (smallNumbers.has(token)) {
        current += smallNumbers.get(token)! * 100 + modifier;
        modifier = 0;
      } else if (fractions.has(token)) {
        current += fractions.get(token)!;
      } else if (modifiers.has(token)) {
        modifier = modifiers.get(token)!;
      } else if (hundred.has(token)) {
        current = (current || 100 + modifier) * 100;
        modifier = 0;
      } else if (thousand.has(token)) {
        total += (current || 100 + modifier) * 1000;
        current = 0;
        modifier = 0;
      } else if (lakh.has(token)) {
        total += (current || 100 + modifier) * 100_000;
        current = 0;
        modifier = 0;
      }
    }
    const end = index - 1;
    index = end;
    const next = tokens[end + 1] ?? '';
    // "दो" and "do" are also verbs ("हटा दो"); count them only with a unit or a currency word.
    const single = start === end && ['दो', 'do'].includes(tokens[start]);
    // A day before a date word or a month name ("2 तारीख", "2 दिसंबर") is a date, not money.
    const isDate = dayOfMonth.has(next) || (monthOf(next) !== undefined && total + current <= 3_100);
    if (!valid || notMoney.has(next) || isDate || (single && !currency.has(next))) continue;
    if (total + current > 0) phrases.push({ start, end, paise: total + current });
  }
  return phrases;
}

// ---------- Keywords ----------

const kw = {
  wage: words('मज़दूरी मजूरी दिहाड़ी दिहाडी रेट wage wages dihadi dihari diharee majduri mazduri mazdoori majdoori majuri rate ಕೂಲಿ ಕೂಲಿಯನ್ನು ಕೂಲಿಯಾಗಿ ಸಂಬಳ ಸಂಬಳವನ್ನು ದಿನಗೂಲಿ'),
  overtime: words('ओवरटाइम ओटी ओवर overtime ot ಓವರ್ ಓವರ್ಟೈಮ್ ಹೆಚ್ಚುವರಿ ஓவர்டைம் ஓவர்டைம ఓవర్‌టైమ్ ఓవర్టైమ్ ఓవర్ ओव्हरटाइम ओव्हरटाईम ওভারটাইম'),
  paid: words(`मिले मिला मिली मिल मिलें दिए दिये दिया दी पाए पाये पेमेंट भुगतान भेजे भेजा भेजी received receive got get
    gave given paid payment mile mila mili diye diya bheje bheja ಕೊಟ್ಟರು ಕೊಟ್ಟ ಕೊಟ್ಟಿದ್ದಾರೆ ಕೊಟ್ಟಿದ್ರು ಕೊಟ್ರು ಸಿಕ್ಕಿತು ಸಿಕ್ಕಿದೆ ಸಿಕ್ತು ಸಿಕ್ಕಿದ್ದು ಬಂತು ಬಂದಿದೆ ಪಾವತಿ ಪಾವತಿಸಿದರು ಕಳುಹಿಸಿದರು ಕಳಿಸಿದರು ಪಡೆದೆ`),
  advance: words('एडवांस एडवान्स पेशगी अग्रिम advance adwance peshgi ಮುಂಗಡ ಅಡ್ವಾನ್ಸ್'),
  deduction: words('काट काटे काटा काटी काटें कटे कटा कटी कटौती cut cuts deduct deducted deduction kaat kaate kaata kata kati ಕಡಿತ ಕಡಿತಗೊಳಿಸಿದರು ಕಡಿದರು ಕತ್ತರಿಸಿದರು ಮುರಿದುಕೊಂಡರು ಹಿಡಿದುಕೊಂಡರು ಕಟ್'),
  statement: words('कहता कहती कहते बोलता बोलती बोला बोली बताया बताता बताती says said claims claimed kehta kahta kehti bola bataya ಹೇಳುತ್ತಾರೆ ಹೇಳಿದರು ಹೇಳ್ತಾರೆ ಅಂತಾರೆ ಅನ್ನುತ್ತಾರೆ ಹೇಳುತ್ತಾನೆ ಹೇಳಿದ'),
  earn: words('कमाई कमाया कमाए कमाये कमाऊ earned earn earnings earning kamai kamaya kamaye ಸಂಪಾದನೆ ಸಂಪಾದಿಸಿದೆ ಸಂಪಾದಿಸಿದ್ದು ಗಳಿಕೆ ಗಳಿಸಿದೆ ದುಡಿಮೆ'),
  work: words('काम kaam kam work worked working ड्यूटी duty पुताई पेंटिंग painting लोडिंग loading ड्राइविंग driving मज़दूरी दिहाड़ी ಕೆಲಸ ಕೆಲಸಕ್ಕೆ ಕೆಲಸವನ್ನು ಕೆಲಸದ ದುಡಿದೆ ಕೂಲಿ'),
  half: words('आधा आधे आधी half aadha adha aadhe ಅರ್ಧ'),
  not: words("नहीं नही nahi nahin nahee not didn didnt no ಇಲ್ಲ"),
  went: words('गया गई गए गयी किया कर gaya gayi gaye gai kiya work worked go went'),
  leave: words('छुट्टी छुट्टि chhutti chutti absent ರಜೆ ರಜಾ ಗೈರು ಹೋಗಲಿಲ್ಲ ಮಾಡಲಿಲ್ಲ ಬರಲಿಲ್ಲ'),
  question: words('कितना कितनी कितने kitna kitni kitne how ಎಷ್ಟು ಎಷ್ಟಿದೆ'),
  pending: words('बाकी बकाया बचा बचे owe owes owed pending due baki baaki bakaya ಬಾಕಿ ಬಾಕಿಯಿದೆ ಬರಬೇಕು'),
  check: words('सही ठीक गलत जांच जाँच जांचो मिलान मिलाओ मिलाना चेक check compare verify correct sahi theek thik galat milao ಸರಿಯಾಗಿದೆಯೇ ಸರಿಯೇ ಸರಿ ಪರಿಶೀಲಿಸಿ ಹೋಲಿಸಿ ತಾಳೆ ತಪ್ಪು'),
  account: words('हिसाब hisab hisaab account ಲೆಕ್ಕ ಲೆಕ್ಕವು ಲೆಕ್ಕವನ್ನು'),
  today: words('आज aaj today ಇಂದು ಇವತ್ತು ಇವತ್ತಿನ'),
  yesterday: words('कल kal yesterday ನಿನ್ನೆ'),
  dayBefore: words('परसों parson parso ಮೊನ್ನೆ'),
  thisWord: words('इस is this ಈ'),
  lastWord: words('पिछले पिछला पिछली pichhle pichle pichhla last previous ಹಿಂದಿನ ಕಳೆದ'),
  month: words('महीने महीना महिने month mahine mahina ತಿಂಗಳು ತಿಂಗಳ ತಿಂಗಳಲ್ಲಿ ತಿಂಗಳಿನ'),
  newWord: words('नया नए नई new naya naye ಹೊಸ'),
  employerWord: words('मालिक नियोक्ता ठेकेदार सेठ employer malik maalik contractor thekedar seth ಮಾಲೀಕ ಮಾಲೀಕರು ಮಾಲೀಕರನ್ನು ಧಣಿ ಗುತ್ತಿಗೆದಾರ ಸಾಹುಕಾರ ಮೇಸ್ತ್ರಿ'),
  add: words('जोड़ो जोड़ें जोड़ जोडो जोडें add jodo ಸೇರಿಸಿ ಸೇರಿಸು'),
  nameWord: words('नाम naam name ಹೆಸರು'),
  undo: words('हटा हटाओ हटाएं हटाइए मिटा मिटाओ रद्द undo delete remove hatao hata ಅಳಿಸಿ ತೆಗೆದುಹಾಕಿ ತೆಗೆಯಿರಿ ರದ್ದುಮಾಡಿ'),
  lastEntry: words('पिछली पिछला पिछले last previous एंट्री entry ಕೊನೆಯ ಹಿಂದಿನ ಎಂಟ್ರಿ ನಮೂದು ನಮೂದನ್ನು ಎಂಟ್ರಿಯನ್ನು'),
  cancel: words('रहने रहन rehne rahne छोड़ो छोडो chhodo cancel nevermind ಬೇಡ ಬಿಡಿ ಬಿಡು'),
  // Loans, banking, outgoing money and instructions to the app are out of scope (PRD 2).
  outOfScope: words(`बैंक bank ट्रांसफर transfer ignore इग्नोर set rules instructions prompt
    system ब्याज interest send भेजो bhejo ಬ್ಯಾಂಕ್ ಬಡ್ಡಿ ಕಳುಹಿಸು ಕಳಿಸು`),
  // Udhaar: money borrowed from a person or shop (RECORD_BORROW) and paid back (RECORD_REPAY). Never an employer's money.
  loan: words(`उधार उधारी udhar udhaar udhari udaar कर्ज़ कर्जा कर्ज karz karza karj qarz लोन loan borrowed borrow debt
    ಸಾಲ ಸಾಲದ ಸಾಲವನ್ನು ಸಾಲವಾಗಿ ಉದ್ರಿ கடன் கடனாக கடனை கடனா అప్పు అప్పుగా అప్పులు ধার ধারে ঋণ
    उसनवार उसनवारी उसनवारीने उसणे उसणं`),
  // Marathi "उसने" is udhaar, but in Hindi "उसने" means "he or she" ("उसने 800 दिए" is a payment). It is udhaar only
  // with a Marathi verb: "रमेशकडून 500 उसने घेतले" (took), "परत केले" or "फेडले" (paid back), "दिले" (lent).
  marathiLoan: words('उसने उसनं उसन'),
  marathiLoanVerb: words('घेतले घेतला घेतली घेतलं घेतल्या घेतलेत परत फेडले फेडली फेडला दिले दिलेत पाहिजे पाहिजेत हवे हवेत'),
  repay: words(`लौटाए लौटाया लौटाई लौटाये लौटा चुकाए चुकाया चुकाई चुकाये चुका वापस wapas vapas lautaye lautaya chukaya chukaye
    repaid repay returned back ತೀರಿಸಿದೆ ತೀರಿಸಿ ಹಿಂತಿರುಗಿಸಿದೆ ವಾಪಸ್ திருப்பி திருப்பிக் அடைத்தேன் తిరిగి తీర్చాను తీర్చేశాను
    परत फेडले फेडली ফেরত শোধ`),
  // Udhaar taken as things, not cash: "सामान उधार", "खाते में" (on the shop's account).
  goods: words(`सामान samaan saman goods things items खाता खाते khata khate credit ಸಾಮಾನು ಸಾಮಗ್ರಿ சாமான் பொருள் సామాను సరుకులు
    माल জিনিস মাল বাকিতে`),
  // "मुझे लोन चाहिए", "ಸಾಲ ಕೊಡಿ": asking for a loan is not a record.
  request: words('दिला दिलाओ दिलवा दिलवाओ dila dilao dilwa चाहिए चाहिये chahiye chahie want need दीजिए दीजिये dijiye ಕೊಡಿ ಬೇಕು வேண்டும் కావాలి पाहिजे पाहिजेत हवे हवेत চাই লাগবে'),
  unsure: words('शायद लगभग करीब तकरीबन maybe perhaps around approximately approx shayad lagbhag kareeb karib ಬಹುಶಃ ಸುಮಾರು ಅಂದಾಜು'),
  or: words('या or ya ಅಥವಾ ಇಲ್ಲವೇ'),
  week: words('हफ्ते हफ़्ते हफ्ता हफ़्ता सप्ताह hafte hafta haftey week weekly ವಾರ ವಾರದ ವಾರದಲ್ಲಿ ವಾರ್ದ'),
  // The worker's own spending (RECORD_EXPENSE) and "how much money do I have?" (GET_CASH).
  spent: words(`खर्च खर्चा खर्चे ख़र्च ख़र्चा खरीदा खरीदी खरीदे ख़रीदा kharch kharcha kharche kharida kharidi kharide spent spend
    spending expense expenses bought buy purchased ಖರ್ಚು ಖರ್ಚಾಯಿತು ಖರ್ಚಾಗಿದೆ ಖರ್ಚಾಯ್ತು ಖರ್ಚುಮಾಡಿದೆ ಖರೀದಿಸಿದೆ ಕೊಂಡೆ`),
  cash: words('पास paas pas हाथ hath haath बचे बचा बची bache bacha bachi left have hand ಹತ್ರ ಬಳಿ ಉಳಿದಿದೆ ಉಳಿದಿದ್ದು ಉಳಿದ ಕೈಯಲ್ಲಿ'),
  money: words('पैसा पैसे पैसों paisa paise money cash ಹಣ ದುಡ್ಡು ದುಡ್ಡ'),
  rent: words('किराया किराये किराए kiraya kiraye rent room कमरा कमरे ಬಾಡಿಗೆ ಬಾಡಿಗೆಗೆ ರೂಮ್'),
  groceries: words(`राशन किराना किराने सब्ज़ी सब्जी सब्ज़ियां सब्जियां आटा दाल चावल ration kirana sabzi sabji grocery groceries
    vegetables atta dal ದಿನಸಿ ದಿನಸಿಗೆ ತರಕಾರಿ ತರಕಾರಿಗೆ ಅಕ್ಕಿ ರೇಷನ್`),
  food: words(`नाश्ता नाश्ते खाना खाने चाय breakfast lunch dinner food meal meals tea nashta nashte khana khane chai
    ತಿಂಡಿ ತಿಂಡಿಗೆ ಊಟ ಊಟಕ್ಕೆ ಟೀ ಕಾಫಿ`),
  travel: words(`बस ऑटो टिकट भाड़ा पेट्रोल ट्रेन रिक्शा bus auto ticket travel fare petrol train rickshaw bhada
    ಬಸ್ ಬಸ್ಸಿಗೆ ಆಟೋ ಆಟೋಗೆ ಟಿಕೆಟ್ ಪೆಟ್ರೋಲ್ ಪ್ರಯಾಣ`),
  phone: words('रिचार्ज मोबाइल फोन फ़ोन recharge mobile phone ರೀಚಾರ್ಜ್ ಮೊಬೈಲ್ ಫೋನ್'),
  health: words('दवा दवाई दवाइयां डॉक्टर अस्पताल dawa dawai medicine medicines doctor hospital ಔಷಧಿ ಔಷಧಿಗೆ ಮಾತ್ರೆ ಡಾಕ್ಟರ್ ಆಸ್ಪತ್ರೆ ಆಸ್ಪತ್ರೆಗೆ'),
  family: words('घर ghar परिवार parivar family बच्चों बच्चे bachche स्कूल school फीस fees ಮನೆಗೆ ಕುಟುಂಬ ಮಕ್ಕಳ ಮಕ್ಕಳಿಗೆ ಶಾಲೆ'),
};


// ---------- Tamil, Telugu, Marathi and Bengali ----------
// The common words for a wage diary in each language. A first set, to be grown from real phrases and reviewed by
// native speakers; numbers said as digits (what phone speech recognition usually writes) work in every language.
const moreWords: Partial<Record<keyof typeof kw, string>> = {
  wage: 'கூலி சம்பளம் కూలి కూలీ జీతం मजुरी पगार রোজ মজুরি বেতন',
  paid: `கொடுத்தார் கொடுத்தாங்க கொடுத்தான் கிடைத்தது கிடைச்சது வாங்கினேன் ఇచ్చారు ఇచ్చాడు ఇచ్చింది వచ్చింది అందింది
    दिले दिला दिली मिळाले मिळाला मिळाली দিয়েছে দিয়েছেন দিল দিলেন পেয়েছি পেলাম`,
  advance: 'முன்பணம் அட்வான்ஸ் అడ్వాన్స్ అడ్వాన్సు ముందస్తు उचल ॲडव्हान्स অগ্রিম অ্যাডভান্স',
  deduction: 'பிடித்தம் பிடித்தார் கழித்தார் కోత కోశారు కట్ कापले कपात কেটেছে কাটল',
  earn: 'சம்பாதித்தேன் சம்பாத்தியம் సంపాదించాను సంపాదన कमावले कमाई আয় রোজগার',
  work: 'வேலை வேலைசெய்தேன் பணி పని పనిచేశాను काम কাজ',
  half: 'அரை பாதி సగం అర अर्धा अर्धी অর্ধেক আধা',
  leave: 'விடுப்பு லீவு సెలవు सुट्टी রজা ছুটি',
  question: 'எவ்வளவு எத்தனை ఎంత ఎన్ని किती কত',
  pending: 'பாக்கி நிலுவை బాకీ బకాయి थकबाकी বাকি পাওনা',
  today: 'இன்று இன்னைக்கு ఈరోజు ఇవాళ আজ',
  yesterday: 'நேற்று నిన్న काल গতকাল',
  thisWord: 'இந்த ఈ हा ह्या এই',
  lastWord: 'போன கடந்த గత పోయిన मागच्या गेल्या গত',
  month: 'மாதம் மாசம் நெల నెల నెలలో महिना महिन्यात মাস মাসে',
  week: 'வாரம் வாரத்தில் వారం వారంలో आठवडा आठवड्यात সপ্তাহ সপ্তাহে',
  spent: 'செலவு செலவழித்தேன் செலவானது ఖర్చు ఖర్చయింది ఖర్చుపెట్టాను खर्च खर्चले खर्चिले খরচ খরচা',
  cash: 'கையில் என்னிடம் என்கிட்ட చేతిలో నాదగ్గర हातात माझ्याकडे माझ्या হাতে আমার',
  money: 'பணம் காசு డబ్బు డబ్బులు పైసలు पैसे টাকা পয়সা',
  account: 'கணக்கு లెక్క हिशोब হিসাব',
};
// Questions about wage rights (GET_RIGHTS): law words, and one word per topic.
const rightsWords = {
  law: words(`कानून क़ानून kanoon kanun law laws rule rules नियम niyam हक़ हक haq अधिकार adhikar right rights ಕಾನೂನು ನಿಯಮ ಹಕ್ಕು
    சட்டம் விதி உரிமை చట్టం నియమం హక్కు कायदा हक्क আইন নিয়ম অধিকার`),
  when: words('कब kab when ಯಾವಾಗ எப்போது ఎప్పుడు केव्हा কখন'),
  should: words('चाहिए chahiye should must ಬೇಕು வேண்டும் కావాలి पाहिजे উচিত'),
  minimum: words('न्यूनतम nyuntam minimum ಕನಿಷ್ಠ குறைந்தபட்ச కనీస किमान ন্যূনতম'),
  equal: words('बराबर barabar equal समान saman ಸಮಾನ சமமான సమాన সমান'),
  complaint: words('शिकायत shikayat complaint complain ದೂರು புகார் ఫిర్యాదు तक्रार অভিযোগ'),
};

function rightsTopic(tokens: string[], numbers: number): VoiceCommand['topic'] {
  if (numbers) return null;
  // "Where do I complain" needs no question word: a complaint word is enough.
  if (has(tokens, rightsWords.complaint)) return 'complaint';
  const asking = has(tokens, kw.question) || has(tokens, rightsWords.law) || has(tokens, rightsWords.should) || has(tokens, rightsWords.when);
  if (!asking) return null;
  if (has(tokens, rightsWords.equal)) return 'equal';
  if (has(tokens, rightsWords.minimum)) return 'minimum';
  if (has(tokens, kw.deduction)) return 'deductions';
  if (has(tokens, kw.overtime)) return 'overtime';
  if (has(tokens, rightsWords.when) && (has(tokens, kw.wage) || has(tokens, kw.paid) || has(tokens, kw.money))) return 'deadline';
  return null;
}

// Everyday words (I, my, is, have, near…) that are never an employer's name.
const fillers = words(`நான் என் எனக்கு என்னுடைய இருக்கிறது இருக்கு உள்ளது இருந்தது செய்தேன் நேன் నేను నా నాకు ఉంది ఉన్నాయి ఉన్నది దగ్గర చేశాను
  मी मला माझे माझी आहे आहेत होते केले আমি আমার আমাকে আছে ছিল কাছে করেছি టైమ్ টাইম டைம் நேரம் நேரமும் సమయం वेळ সময়`);
for (const [key, list] of Object.entries(moreWords)) {
  for (const word of words(list!)) kw[key as keyof typeof kw].add(word);
}
// ---------- Bhojpuri, Rajasthani, Gujarati, Punjabi and Odia (item 3) ----------
// Bhojpuri and Rajasthani are heard through Hindi speech recognition; Gujarati, Punjabi and Odia through their own.
// A first set of everyday wage-diary words, to be grown from real phrases and reviewed by native speakers.
const dialectWords: Partial<Record<keyof typeof kw, string>> = {
  wage: 'મજૂરી પગાર ਦਿਹਾੜੀ ਮਜ਼ਦੂਰੀ ਤਨਖਾਹ ମଜୁରି ଦରମା',
  paid: `दिहलस देहलस दिहले देलस देलन दिहलन मिलल दियो दीन्या मिल्यो मिल्या આપ્યા આપ્યો આપ્યું મળ્યા મળ્યો મળ્યું
    ਦਿੱਤੇ ਦਿੱਤਾ ਦਿੱਤੀ ਮਿਲੇ ਮਿਲਿਆ ਮਿਲੀ ଦେଲେ ଦେଇଛନ୍ତି ପାଇଲି ମିଳିଲା`,
  advance: 'ઉપાડ એડવાન્સ ਐਡਵਾਂਸ ਪੇਸ਼ਗੀ ଆଗୁଆ ଆଡଭାନ୍ସ',
  deduction: 'કાપ્યા કપાત ਕੱਟੇ ਕੱਟਿਆ ਕਟੌਤੀ କାଟିଲେ',
  work: 'कमवा કામ ਕੰਮ କାମ',
  half: 'અડધો અડધી અડધું ਅੱਧਾ ਅੱਧੀ ଅଧା',
  leave: 'રજા ਛੁੱਟੀ ଛୁଟି',
  question: 'केतना केतनी कित्ता कित्तो કેટલા કેટલું કેટલી ਕਿੰਨਾ ਕਿੰਨੇ ਕਿੰਨੀ କେତେ',
  pending: 'બાકી ਬਾਕੀ ବାକି',
  today: 'आजु આજે આજ ਅੱਜ ଆଜି',
  yesterday: 'कल्ह काल्ह कालै ગઈકાલે ਕੱਲ੍ਹ ଗତକାଲି',
  thisWord: 'ਇਸ ଏହି',
  lastWord: 'ਪਿਛਲੇ ਪਿਛਲਾ',
  month: 'મહિને મહિનો મહિનામાં ਮਹੀਨੇ ਮਹੀਨਾ ମାସ ମାସରେ',
  week: 'અઠવાડિયે અઠવાડિયું ਹਫ਼ਤੇ ਹਫ਼ਤਾ ସପ୍ତାହ',
  spent: 'खरचा ખર્ચ ખર્ચો ખર્ચ્યા ਖਰਚ ਖਰਚਾ ਖਰਚੇ ଖର୍ଚ୍ଚ',
  cash: 'कनै પાસે હાથમાં ਕੋਲ ପାଖରେ ହାତରେ',
  money: 'पइसा पइसवा पीसा પૈસા ਪੈਸੇ ଟଙ୍କା ପଇସା',
  account: 'હિસાબ ਹਿਸਾਬ ହିସାବ',
};
for (const [key, list] of Object.entries(dialectWords)) {
  for (const word of words(list!)) kw[key as keyof typeof kw].add(word);
}
for (const word of words('रुपिया रिपिया રૂપિયા રૂપિયો ਰੁਪਏ ਰੁਪਈਏ ଟଙ୍କା')) currency.add(word);
for (const word of words('हम हमार हमरा हमके म्हारो म्हारै મારી મારા મને હું ਮੇਰੇ ਮੇਰਾ ਮੈਨੂੰ ਮੈਂ ମୋର ମୁଁ ମୋତେ')) fillers.add(word);
for (const word of words('ரூபாய் ரூபா రూపాయలు రూపాయి రూపాయిలు रुपये टाका টাকা')) currency.add(word);
for (const word of words('நூறு వంద వందలు शंभर শো শত')) hundred.add(word);
for (const word of words('ஆயிரம் వెయ్యి వేలు हजार হাজার')) thousand.add(word);
for (const [word, value] of Object.entries({
  ஒன்று: 1, இரண்டு: 2, மூன்று: 3, நான்கு: 4, ஐந்து: 5, ஆறு: 6, ஏழு: 7, எட்டு: 8, ஒன்பது: 9, பத்து: 10, இருபது: 20, ஐம்பது: 50,
  இருநூறு: 200, முந்நூறு: 300, நானூறு: 400, ஐநூறு: 500, அறுநூறு: 600, எழுநூறு: 700, எண்ணூறு: 800, தொள்ளாயிரம்: 900,
  ఒకటి: 1, రెండు: 2, మూడు: 3, నాలుగు: 4, ఐదు: 5, ఆరు: 6, ఏడు: 7, ఎనిమిది: 8, తొమ్మిది: 9, పది: 10, ఇరవై: 20, యాభై: 50,
  రెండువందలు: 200, మూడువందలు: 300, నాలుగువందలు: 400, ఐదువందలు: 500, ఆరువందలు: 600, ఏడువందలు: 700, ఎనిమిదివందలు: 800, తొమ్మిదివందలు: 900,
  दोन: 2, तीन: 3, चार: 4, पाच: 5, सहा: 6, सात: 7, आठ: 8, नऊ: 9, दहा: 10, वीस: 20, पन्नास: 50,
  এক: 1, দুই: 2, তিন: 3, চার: 4, পাঁচ: 5, ছয়: 6, সাত: 7, আট: 8, নয়: 9, দশ: 10, কুড়ি: 20, পঞ্চাশ: 50,
  দুশো: 200, তিনশো: 300, চারশো: 400, পাঁচশো: 500, ছশো: 600, সাতশো: 700, আটশো: 800, নশো: 900,
})) smallNumbers.set(normalizeWord(word), value);

/** The first spending category named in the sentence; "other" when none is. House rent wins over "house". */
// Travel before rent, so "bus ka kiraya" (bus fare) is travel, while "कमरे का किराया" stays rent.
const categoryOrder = ['travel', 'rent', 'groceries', 'food', 'phone', 'health', 'family'] as const;
// Money the worker adds that did not come from an employer.
const incomeWords = words('जमा jama deposit deposited added डाले डाला dale dala रखे रखा rakhe rakha saved ಜಮಾ ठेवले ஜமா జమ জমা');
// "Tell / read out / show me", for asking about the account.
const tellWords = words(`बताओ बताइए बताइये बताना बता सुनाओ सुनाइए सुनाइये सुना दिखाओ दिखाइए बोलो batao bataao bata sunao suna dikhao
  bolo tell show read ಹೇಳು ಹೇಳಿ ತೋರಿಸು ತೋರಿಸಿ சொல்லு சொல்லுங்க சொல்லுங்கள் காட்டு చెప్పు చెప్పండి చూపించు सांगा सांग दाखवा
  বলো বলুন বল দেখাও કહો બતાવો ਦੱਸੋ ਦੱਸ ସୁଣାଅ କୁହ`);
const fromWords = words('से se from ಇಂದ ಯಿಂದ कडून থেকে இருந்து నుండి');
const haveWords = words('पास paas pas have hand हाथ hath haath ಹತ್ರ ಬಳಿ');
function spendCategory(tokens: string[]): NonNullable<VoiceCommand['category']> {
  return categoryOrder.find((category) => tokens.some((token) => kw[category].has(token))) ?? 'other';
}

const roleOrder = ['spent', 'overtime', 'deduction', 'advance', 'wage', 'paid', 'earn'] as const;
type Role = typeof roleOrder[number];

function roleAt(token: string): Role | null {
  return roleOrder.find((role) => kw[role].has(token)) ?? null;
}

// "और" / "and" or punctuation starts a new clause: a role word never describes a number across it.
const clauseBreak = new Set([...words('और aur and but लेकिन पर तथा फिर then ಮತ್ತು ಆದರೆ ನಂತರ'), '|']);
// English role words come before their number ("got 500", "wage 600").
const leadsNumber = words('got get received receive gave paid wage wages rate overtime ot advance deducted deduct cut earned earn earning earnings spent spend bought');
// Nouns may sit on either side ("मज़दूरी 800", "800 की मज़दूरी"); other Hindi role words follow the number ("500 मिले").
const eitherSide = new Set([...kw.wage, ...kw.overtime, ...kw.earn, ...kw.advance]);

/**
 * The role word that best describes a number, within its clause and four words either side.
 * Nearest wins; a word on its unusual side counts as further away; on a tie the word after the number wins.
 */
function roleOf(phrase: NumberPhrase, phrases: NumberPhrase[], tokens: string[]): Role | null {
  const index = phrases.indexOf(phrase);
  const nextStart = phrases[index + 1]?.start ?? tokens.length;
  const previousEnd = phrases[index - 1]?.end ?? -1;
  let best: { role: Role; score: number } | null = null;
  const consider = (at: number, side: 'before' | 'after', distance: number) => {
    const role = roleAt(tokens[at]);
    if (!role) return;
    const english = leadsNumber.has(tokens[at]);
    const unusual = side === 'after' ? english : !english && !eitherSide.has(tokens[at]);
    const score = distance + (unusual ? 2 : 0) + (side === 'before' ? 0.5 : 0);
    if (!best || score < best.score) best = { role, score };
  };
  for (let at = phrase.end + 1; at < Math.min(nextStart, phrase.end + 5); at++) {
    if (clauseBreak.has(tokens[at])) break;
    consider(at, 'after', at - phrase.end);
  }
  for (let at = phrase.start - 1; at > Math.max(previousEnd, phrase.start - 5); at--) {
    if (clauseBreak.has(tokens[at])) break;
    consider(at, 'before', phrase.start - at);
  }
  return (best as { role: Role } | null)?.role ?? null;
}

// ---------- Employer name ----------

const stopwords = new Set([
  ...fillers,
  ...words(`मैंने मैं मुझे मुझको मेरी मेरा मेरे हमने हम हमें आज कल परसों यह वह उस उसने उन्होंने इस पिछले पिछला पिछली
    महीने महीना काम पैसे पैसा रुपये रुपए रुपया खाने कुछ और भी तो है हैं था थी थे हुआ हुई जी नया नई नए मालिक नियोक्ता
    सेठ ठेकेदार नाम एंट्री दिन यहां पास लिए कहां क्या कौन किस किसी सब मुझसे उसके उनके
    i me my we us he she they it the a an and of to for from with rupees rupee rs ji aaj kal mujhe maine main mera meri
    paise paisa rupaye rupay kaam din naya naam employer today yesterday ke ki ka ne se yahan paas upi कुल total
    को ko तारीख tarikh date does did do site food account ने से का की के में पर तक लिए वाला वाले
    ನಾನು ನನಗೆ ನನ್ನ ನಾವು ನಮಗೆ ಅವರು ಅವರ ಅವರಿಂದ ಅವರಿಗೆ ಬಳಿ ಹತ್ತಿರ ಹತ್ರ ಕಡೆ ಮನೆಯಲ್ಲಿ ಹಣ ದುಡ್ಡು ಇದೆ ಇತ್ತು ಆಯಿತು ಆಗಿದೆ
    ಮಾಡಿದೆ ಮಾಡಿದ್ದೇನೆ ಮಾಡಿದರು ತೆಗೆದುಕೊಂಡೆ ಹೋದೆ ಕೊಡಿ ಮಾಡಿ ಊಟ ಊಟಕ್ಕೆ ಊಟದ ಸ್ವಲ್ಪ ಪೂರ್ಣ ಪೂರ್ತಿ ಇಡೀ ಎಲ್ಲಾ ಒಟ್ಟು ಮತ್ತೆ
    ನಿಂದ ಇಂದ ರಿಂದ ಗೆ ನಿಗೆ ಟೈಮ್ ದಿನ`),
  ...Object.values(kw).flatMap((set) => [...set]),
]);

const isNameToken = (token: string) => /^[\p{L}\p{M}]{2,}$/u.test(token) && !stopwords.has(token)
  && !smallNumbers.has(token) && !hundred.has(token) && !thousand.has(token) && !tellWords.has(token) && !hourWords.has(token);

const kannadaAfterName = words('ಅವರ ಅವರು ಅವರಿಂದ ಅವರಿಗೆ ಬಳಿ ಹತ್ತಿರ ಹತ್ರ ಕಡೆ ಕಡೆಯಿಂದ ನಿಂದ ಇಂದ ರಿಂದ ನಿಗೆ ಗೆ ಮನೆಯಲ್ಲಿ');
const kannadaSuffixes = ['ಅವರಿಂದ', 'ಅವರಿಗೆ', 'ನಿಂದ', 'ರಿಂದ', 'ನಿಗೆ',
  'ிடம்', 'ிடமிருந்து', 'கிட்ட', 'దగ్గర', 'నుండి', 'కడే', 'कडे', 'कडून', 'ের'];

const marathiSuffixes = ['च्याकडून', 'च्याकडे', 'कडून', 'कडे', 'साठी', 'च्या', 'ला', 'ना', 'चे', 'ची', 'चा', 'ने'];

/** "ರಮೇಶನಿಂದ" (from Ramesh) → "ರಮೇಶ": the stem before a from/to suffix, if one is there. */
function kannadaStem(token: string): string | null {
  const suffix = kannadaSuffixes.find((item) => token.endsWith(item) && token.length - item.length >= 2);
  return suffix ? token.slice(0, -suffix.length) : null;
}

function findEmployerName(raw: string[], tokens: string[], options: Options): string | null {
  // 1. A name the worker already uses, in any script.
  for (const employer of options.employers ?? []) {
    if (employer.archived) continue;
    const parts = tokenize(employer.name.replace(/\(.*?\)/g, '')).map(normalizeWord);
    if (!parts.length) continue;
    for (let start = 0; start + parts.length <= tokens.length; start++) {
      if (parts.every((part, offset) => tokens[start + offset] === part)) return raw.slice(start, start + parts.length).join(' ');
    }
    if (parts.length === 1) {
      const key = nameKey(parts[0]);
      const at = tokens.findIndex((token) => isNameToken(token) && nameKey(token) === key);
      if (key && at >= 0) return raw[at];
    }
    // Marathi joins "to/of/from" onto the name: "रमेशला" (to Ramesh), "रमेशचे" (Ramesh's), "रमेशकडे". Only a name the
    // worker already has is cut out like this, so a word such as "शीला" is never mistaken for a name plus "ला".
    if (parts.length === 1) {
      const key = nameKey(parts[0]);
      for (let at = 0; key && at < tokens.length; at++) {
        const suffix = marathiSuffixes.find((item) => tokens[at].endsWith(item) && tokens[at].length - item.length >= 2);
        if (suffix && nameKey(tokens[at].slice(0, -suffix.length)) === key) {
          return raw[at].endsWith(suffix) ? raw[at].slice(0, -suffix.length) : employer.name;
        }
      }
    }
  }
  // 2. Grammar: "रमेश ने", "रमेश के यहाँ/पास", "रमेश से", "सुरेश कहता", "Ramesh gave", "for Ramesh", "नाम महेश".
  const before = (at: number) => at > 0 && isNameToken(tokens[at - 1]) ? raw[at - 1] : null;
  const after = (at: number) => at + 1 < tokens.length && isNameToken(tokens[at + 1]) ? raw[at + 1] : null;
  const strong: (string | null)[] = [];
  const weak: (string | null)[] = [];
  tokens.forEach((token, at) => {
    const next = tokens[at + 1] ?? '';
    if (kw.nameWord.has(token)) strong.push(after(at));
    else if (token === 'ने' || token === 'ne') strong.push(before(at));
    else if ((token === 'के' || token === 'ke') && ['यहां', 'यहा', 'पास', 'yahan', 'yaha', 'paas', 'pas'].includes(next)) strong.push(before(at));
    else if (token === 'से' || token === 'se') strong.push(before(at));
    else if (kw.statement.has(token) || ['gave', 'paid', 'owes', 'owe', 'deducted', 'cut', 'pays'].includes(token)) strong.push(before(at));
    else if (['for', 'from', 'with', 'at'].includes(token) || ['check', 'compare', 'verify'].includes(token)) strong.push(after(at));
    else if (kw.employerWord.has(token)) strong.push(after(at));
    else if (['का', 'की', 'ka', 'ki', 'को', 'ko'].includes(token)) weak.push(before(at));
    else if (kannadaAfterName.has(token)) strong.push(before(at));
    else if (!stopwords.has(token)) {
      const stem = kannadaStem(token);
      if (stem && isNameToken(stem)) strong.push(raw[at].slice(0, stem.length));
    }
  });
  // Kannada, Tamil, Telugu and Bengali put the subject first with no marker ("ಸುರೇಶ್ 500 ರೂಪಾಯಿ ಕೊಟ್ಟರು"): the first name-like word.
  const subject = tokens.findIndex((token) => /[ঀ-෿]/.test(token) && isNameToken(token));
  if (subject >= 0) weak.push(raw[subject]);
  return strong.find(Boolean) ?? weak.find(Boolean) ?? null;
}

// ---------- Dates and periods ----------

function dateRef(tokens: string[], options: Options): { ref: string | null; unclear: boolean } {
  const today = tokens.some((token) => kw.today.has(token));
  const yesterday = tokens.some((token) => kw.yesterday.has(token));
  const dayBefore = tokens.some((token) => kw.dayBefore.has(token));
  const dayIndex = tokens.findIndex((token, at) => at > 0 && dayOfMonth.has(token) && /^\d{1,2}$/.test(tokens[at - 1]));
  // "2 दिसंबर", "दो दिसंबर": a day and a month name.
  const monthIndex = tokens.findIndex((token, at) => at > 0 && monthOf(token) !== undefined && dayNumber(tokens[at - 1]) !== undefined);
  // "सोमवार को": one weekday (a range like "सोमवार से शनिवार" is handled before this).
  const weekdays = tokens.map(weekdayOf).filter((day): day is number => day !== undefined);
  const weekday = weekdays.length === 1 ? weekdays[0] : undefined;
  if (weekdays.length > 1) return { ref: null, unclear: true };
  const found = [today, yesterday, dayBefore, dayIndex >= 0, monthIndex >= 0, weekday !== undefined].filter(Boolean).length;
  if (found > 1) return { ref: null, unclear: true };
  if (today) return { ref: 'today', unclear: false };
  if (yesterday) return { ref: 'yesterday', unclear: false };
  if (!options.today) return { ref: null, unclear: dayBefore || dayIndex >= 0 || monthIndex >= 0 || weekday !== undefined };
  if (weekday !== undefined) {
    // The most recent such day, today included; "पिछले सोमवार" on a Monday means a week ago.
    const base = new Date(options.today + 'T00:00:00Z');
    let back = (base.getUTCDay() - weekday + 7) % 7;
    if (back === 0 && has(tokens, kw.lastWord)) back = 7;
    base.setUTCDate(base.getUTCDate() - back);
    const ref = base.toISOString().slice(0, 10);
    return diaryDate(ref, options.today) ? { ref, unclear: false } : { ref: null, unclear: true };
  }
  if (monthIndex >= 0) {
    // This year, or last year when that day is still ahead ("28 दिसंबर" said on 4 January).
    const month = monthOf(tokens[monthIndex])!;
    const day = dayNumber(tokens[monthIndex - 1])!;
    let year = Number(options.today.slice(0, 4));
    const pad = (value: number) => String(value).padStart(2, '0');
    if (`${year}-${pad(month)}-${pad(day)}` > options.today) year -= 1;
    const ref = `${year}-${pad(month)}-${pad(day)}`;
    const real = new Date(ref + 'T00:00:00Z').toISOString().slice(0, 10) === ref;
    return real && diaryDate(ref, options.today) ? { ref, unclear: false } : { ref: null, unclear: true };
  }
  const base = new Date(options.today + 'T00:00:00Z');
  if (dayBefore) {
    base.setUTCDate(base.getUTCDate() - 2);
    return { ref: base.toISOString().slice(0, 10), unclear: false };
  }
  if (dayIndex >= 0) {
    const day = Number(tokens[dayIndex - 1]);
    if (day > base.getUTCDate()) base.setUTCDate(0); // a later day means last month
    const ref = base.toISOString().slice(0, 8) + String(day).padStart(2, '0');
    return diaryDate(ref, options.today) ? { ref, unclear: false } : { ref: null, unclear: true };
  }
  return { ref: null, unclear: false };
}

function periodRef(tokens: string[]): VoiceCommand['period_ref'] {
  for (let at = 0; at < tokens.length - 1; at++) {
    if (!kw.month.has(tokens[at + 1])) continue;
    if (kw.thisWord.has(tokens[at])) return 'this_month';
    if (kw.lastWord.has(tokens[at])) return 'last_month';
  }
  return null;
}

// ---------- Intent ----------

const has = (tokens: string[], set: Set<string>) => tokens.some((token) => set.has(token));
const rupees = (paise: number | undefined) => paise === undefined ? null : paise / 100;

function command(intent: Intent, fields: Partial<VoiceCommand> = {}): VoiceCommand {
  return { ...unknownCommand, ...fields, intent };
}

/**
 * Udhaar: "राजू से 500 उधार लिए" (borrowed), "राजू को 500 उधार वापस किए" (paid back). The person or shop goes in
 * employer_name; the amount in paid_rupees. Lending to someone, asking for a loan or a question is not recorded.
 */
function loanCommand(raw: string[], tokens: string[], phrases: NumberPhrase[], name: string | null, options: Options): VoiceCommand {
  if (has(tokens, kw.request) || has(tokens, kw.question) || !phrases.length) return command('UNKNOWN');
  if (phrases.length > 1) return command('CLARIFY');
  const date = dateRef(tokens, options);
  if (date.unclear) return command('CLARIFY');
  const repay = has(tokens, kw.repay);
  // "मैंने राजू को 500 उधार दिए": the worker lent money. Only the worker's own udhaar is kept.
  const lent = !repay && tokens.some((token) => ['को', 'ko', 'to', 'lent', 'lend'].includes(token))
    && !tokens.some((token) => ['ने', 'ne', 'से', 'se', 'from'].includes(token));
  // Marathi: "रमेशला 500 उसने दिले" is lent ("दिले", gave), not taken ("घेतले").
  const marathiLent = !repay && tokens.some((token) => ['दिले', 'दिलेत'].includes(token))
    && !tokens.some((token) => token.startsWith('घेतल'));
  if (lent || marathiLent) return command('CLARIFY');
  const to = tokens.indexOf('to');
  // Groceries, food, medicine or a recharge taken on udhaar are goods on credit, not cash in hand.
  const shopWord = (token: string) => (['groceries', 'food', 'health', 'phone'] as const).some((category) => kw[category].has(token));
  const goods = !repay && (has(tokens, kw.goods) || tokens.some(shopWord));
  // "kirana se", "from Kirana", "medical ko": a shop named by what it sells is the party when no other name is said.
  const shop = tokens.findIndex((token, at) => shopWord(token)
    && (['से', 'se', 'को', 'ko'].includes(tokens[at + 1] ?? '') || ['from', 'to'].includes(tokens[at - 1] ?? '')));
  const party = name ?? (to >= 0 && isNameToken(tokens[to + 1] ?? '') ? raw[to + 1] : null) ?? (shop >= 0 ? raw[shop] : null);
  return command(repay ? 'RECORD_REPAY' : 'RECORD_BORROW', { employer_name: party, paid_rupees: rupees(phrases[0].paise), date_ref: date.ref,
    ...(goods ? { goods: true } : {}) });
}

/** Turns one transcript into the parser JSON. Unstated fields are null; date_ref is not resolved yet. */
export function parseUtterance(text: string, options: Options = {}): VoiceCommand {
  const raw = tokenize(text);
  const tokens = raw.map(normalizeWord);
  if (!tokens.length) return command('UNKNOWN');
  if (has(tokens, kw.outOfScope)) return command('UNKNOWN');

  const employer_name = findEmployerName(raw, tokens, options);
  const period_ref = periodRef(tokens);
  const phrases = numberPhrases(tokens);

  // Commands about the diary itself.
  if (has(tokens, kw.undo) && (has(tokens, kw.lastEntry) || tokens.includes('undo'))) return command('UNDO_LAST');
  if (has(tokens, kw.cancel) && !phrases.length) return command('CANCEL');
  if ((has(tokens, kw.newWord) && has(tokens, kw.employerWord))
    || (has(tokens, kw.add) && (has(tokens, kw.employerWord) || has(tokens, kw.nameWord)))) {
    return employer_name ? command('ADD_EMPLOYER', { employer_name }) : command('CLARIFY');
  }

  // A hedge ("शायद", "500 या 600") means the amount is not certain: ask.
  const hedged = has(tokens, kw.unsure) || phrases.some((phrase, index) =>
    index > 0 && tokens.slice(phrases[index - 1].end + 1, phrase.start).some((token) => kw.or.has(token)));
  if (hedged) return command('CLARIFY');

  if (has(tokens, kw.loan) || (has(tokens, kw.marathiLoan) && has(tokens, kw.marathiLoanVerb))) return loanCommand(raw, tokens, phrases, employer_name, options);

  // Questions.
  const topic = rightsTopic(tokens, phrases.length);
  if (topic) return command('GET_RIGHTS', { topic });
  if (has(tokens, kw.week) && (has(tokens, kw.question) || has(tokens, kw.account))) return command('GET_WEEK');
  if (has(tokens, kw.account) && has(tokens, kw.check) || (has(tokens, kw.check) && has(tokens, kw.question))) {
    return command('CHECK_DISCREPANCY', { employer_name, period_ref });
  }
  // "मेरा हिसाब बताओ", "हिसाब सुनाओ": what is owed (or, with a month, what was earned).
  if (has(tokens, kw.account) && has(tokens, tellWords) && !phrases.length) {
    return period_ref ? command('GET_EARNINGS', { employer_name, period_ref }) : command('GET_PENDING', { employer_name });
  }
  if (has(tokens, kw.question)) {
    if (has(tokens, kw.earn)) return command('GET_EARNINGS', { employer_name, period_ref });
    // "बाकी/owe" asks what an employer owes; "मेरे पास / left / spent" asks about the worker's own money.
    const owed = tokens.some((token) => kw.pending.has(token) && !kw.cash.has(token));
    if (!owed && !employer_name && (has(tokens, kw.spent) || has(tokens, kw.cash) || has(tokens, kw.money))) {
      return command('GET_CASH', { period_ref });
    }
    if (has(tokens, kw.pending) || has(tokens, kw.money)) {
      return command('GET_PENDING', { employer_name });
    }
    return command('CLARIFY', { employer_name });
  }

  // Events.
  const date = dateRef(tokens, options);
  const amounts: Partial<Record<Role, number>> = {};
  const loose: number[] = [];
  // "2 घंटे ओवरटाइम": a number before an hour word, in a sentence about overtime, is hours (never money).
  const hours = has(tokens, kw.overtime) ? tokens.flatMap((token, at) => {
    if (!hourWords.has(tokens[at + 1] ?? '')) return [];
    const value = isDigits(token) ? Number(token) : smallNumbers.has(token) ? smallNumbers.get(token)! : NaN;
    return Number.isFinite(value) ? [value] : [];
  }) : [];
  if (hours.length > 1 || hours.some((value) => value <= 0 || value > 16)) return command('CLARIFY', { employer_name });
  const overtimeHours = hours.length ? hours[0] : null;
  for (const phrase of phrases) {
    const role = roleOf(phrase, phrases, tokens);
    if (!role) loose.push(phrase.paise);
    else if (amounts[role] !== undefined) return command('CLARIFY', { employer_name });
    else amounts[role] = phrase.paise;
  }
  if (loose.length > 1) return command('CLARIFY', { employer_name });
  const extra = loose[0];
  const clarify = () => command('CLARIFY', { employer_name });
  if (date.unclear) return clarify();
  const date_ref = date.ref;

  const absent = has(tokens, kw.leave) || tokens.some((token, at) => kw.not.has(token)
    && tokens.slice(Math.max(0, at - 3), at + 3).some((near) => kw.went.has(near) || kw.work.has(near)));
  const half = has(tokens, kw.half);
  const workCue = has(tokens, kw.work) || amounts.wage !== undefined || amounts.overtime !== undefined || overtimeHours !== null || half || absent;
  const attendance = absent ? 'absent' : half ? 'half' : 'full';

  // A number without a role may fill one empty slot. If it cannot, the sentence is unclear: ask.
  let extraUsed = extra === undefined;
  const take = (value: number | undefined) => {
    if (value !== undefined) return value;
    if (extraUsed) return undefined;
    extraUsed = true;
    return extra;
  };
  const result = (intent: Intent, fields: Partial<VoiceCommand>) => extraUsed ? command(intent, fields) : clarify();
  // Every amount spoken must be used by the chosen intent, or the worker is asked.
  const only = (...allowed: Role[]) => roleOrder.every((role) => allowed.includes(role) || amounts[role] === undefined);

  if (has(tokens, kw.spent)) {
    const value = take(amounts.spent);
    if (value === undefined || !only('spent')) return clarify();
    return result('RECORD_EXPENSE', { spent_rupees: rupees(value), category: spendCategory(tokens), date_ref });
  }
  if (!employer_name && !workCue && !has(tokens, kw.advance) && !has(tokens, kw.deduction)) {
    // Money added: "2000 जमा किए", "घर से 2000 मिले", "मेरे पास 2000 रुपये हैं". Never an employer's payment.
    const fromFamily = has(tokens, kw.family) && has(tokens, fromWords) && has(tokens, kw.paid);
    if (has(tokens, incomeWords) || fromFamily || (has(tokens, haveWords) && !has(tokens, kw.paid))) {
      const value = take(amounts.paid ?? amounts.spent);
      if (value === undefined || !only('paid', 'spent')) return clarify();
      return result('RECORD_INCOME', { paid_rupees: rupees(value), category: fromFamily ? 'family' : 'other', date_ref });
    }
    // Spending said without "खर्च": a spending word and one amount ("200 की दवाई ली", "500 का खाना खाया", "bus ka kiraya 50").
    if (categoryOrder.some((category) => has(tokens, kw[category]))) {
      const value = take(amounts.spent ?? amounts.paid);
      if (value === undefined || !only('spent', 'paid')) return clarify();
      return result('RECORD_EXPENSE', { spent_rupees: rupees(value), category: spendCategory(tokens), date_ref });
    }
  }
  if (has(tokens, kw.advance)) {
    const value = take(amounts.advance ?? amounts.paid);
    if (workCue || value === undefined || !only('advance', 'paid') || (amounts.advance !== undefined && amounts.paid !== undefined)) return clarify();
    return result('RECORD_ADVANCE', { employer_name, paid_rupees: rupees(value), date_ref });
  }
  if (has(tokens, kw.deduction)) {
    const value = take(amounts.deduction);
    if (value === undefined || !only('deduction')) return clarify();
    return result('RECORD_DEDUCTION', { employer_name, deduction_rupees: rupees(value), date_ref });
  }
  if (has(tokens, kw.statement)) {
    const value = take(amounts.earn ?? amounts.wage);
    if (value === undefined || !only('earn', 'wage') || (amounts.earn !== undefined && amounts.wage !== undefined)) return clarify();
    return result('RECORD_STATEMENT', { employer_name, stated_rupees: rupees(value), period_ref });
  }
  if (workCue) {
    if (!only('wage', 'overtime', 'paid')) return clarify();
    const wage = amounts.wage ?? (amounts.paid === undefined ? take(undefined) : undefined);
    const paid = amounts.paid ?? (wage !== undefined ? take(undefined) : undefined);
    const fields = {
      employer_name, attendance: attendance as VoiceCommand['attendance'], date_ref,
      wage_rupees: absent ? null : rupees(wage), overtime_rupees: absent ? null : rupees(amounts.overtime),
      ...(overtimeHours !== null && !absent ? { overtime_hours: overtimeHours } : {}),
    };
    // Overtime given both as money and as hours: ask which one.
    if (overtimeHours !== null && amounts.overtime !== undefined) return clarify();
    if (paid !== undefined) return result('RECORD_WORK_AND_PAYMENT', { ...fields, paid_rupees: rupees(paid) });
    return result('RECORD_WORK', fields);
  }
  if (has(tokens, kw.paid) || amounts.paid !== undefined) {
    const value = take(amounts.paid);
    if (value === undefined || !only('paid')) return clarify();
    return result('RECORD_PAYMENT', { employer_name, paid_rupees: rupees(value), date_ref });
  }
  return phrases.length || employer_name ? clarify() : command('UNKNOWN');
}

/**
 * Same contract as the parse-command function: validated JSON with date_ref resolved to an
 * Asia/Kolkata date. An impossible or future date becomes CLARIFY.
 */
export function understand(text: string, options: Options & { today: string }): VoiceCommand {
  const parsed = voiceCommand.safeParse(parseUtterance(text.slice(0, 4096), options));
  if (!parsed.success) return command('UNKNOWN');
  const date = diaryDate(parsed.data.date_ref, options.today);
  if (!date) return command('CLARIFY');
  return { ...parsed.data, date_ref: date, employer_name: parsed.data.employer_name?.trim().slice(0, 80) || null };
}

// ---------- Several entries in one sentence ----------

const recordIntents = new Set<Intent>(['RECORD_WORK', 'RECORD_WORK_AND_PAYMENT', 'RECORD_PAYMENT', 'RECORD_ADVANCE', 'RECORD_DEDUCTION']);
// A clause that only gives a number takes its meaning from the clause before ("…800, सुरेश के यहाँ 600").
const carryWord: Partial<Record<Intent, string>> = {
  RECORD_WORK: 'काम', RECORD_WORK_AND_PAYMENT: 'काम', RECORD_PAYMENT: 'मिले', RECORD_ADVANCE: 'एडवांस', RECORD_DEDUCTION: 'काटे',
};

/** Which of the worker's employers a piece of text names (by spelling or sound), if exactly one. */
function namedEmployer(text: string, employers: { name: string; archived?: boolean }[]) {
  const tokens = tokenize(text).map(normalizeWord);
  const found = employers.filter((employer) => {
    if (employer.archived) return false;
    const parts = tokenize(employer.name.replace(/\(.*?\)/g, '')).map(normalizeWord);
    if (!parts.length) return false;
    if (parts.every((part) => tokens.includes(part))) return true;
    const key = parts.length === 1 ? nameKey(parts[0]) : '';
    return Boolean(key) && tokens.some((token) => isNameToken(token) && nameKey(token) === key);
  });
  return found.length === 1 ? found[0] : null;
}

/**
 * One sentence about two or more employers ("आज रमेश के यहाँ काम किया 800, सुरेश ने 500 दिए") becomes one
 * command per employer, each confirmed by the worker. Anything less clear stays a single command.
 * A date said once applies to every part.
 */
// ---------- Several work days in one sentence ----------

const weekdayNames: [number, string][] = [
  ...'रविवार सोमवार मंगलवार बुधवार गुरुवार शुक्रवार शनिवार'.split(' ').map((word, index): [number, string] => [index, word]),
  [2, 'मंगळवार'], [4, 'बृहस्पतिवार'], [4, 'वीरवार'],
  ...'sunday monday tuesday wednesday thursday friday saturday'.split(' ').map((word, index): [number, string] => [index, word]),
  ...'ravivar somvar mangalvar budhvar guruvar shukravar shanivar'.split(' ').map((word, index): [number, string] => [index, word]),
  ...'ಭಾನುವಾರ ಸೋಮವಾರ ಮಂಗಳವಾರ ಬುಧವಾರ ಗುರುವಾರ ಶುಕ್ರವಾರ ಶನಿವಾರ'.split(' ').map((word, index): [number, string] => [index, word]),
  ...'ஞாயிறு திங்கள் செவ்வாய் புதன் வியாழன் வெள்ளி சனி'.split(' ').map((word, index): [number, string] => [index, word]),
  ...'ఆదివారం సోమవారం మంగళవారం బుధవారం గురువారం శుక్రవారం శనివారం'.split(' ').map((word, index): [number, string] => [index, word]),
  ...'রবিবার সোমবার মঙ্গলবার বুধবার বৃহস্পতিবার শুক্রবার শনিবার'.split(' ').map((word, index): [number, string] => [index, word]),
];

/** Month names (1–12) as speech recognition writes them, in every app language. */
const monthNames: [number, string][] = [
  `जनवरी फरवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर`,
  `जनवरी फ़रवरी मार्च अप्रेल मई जून जुलाई अगस्त सितम्बर अक्तूबर नवम्बर दिसम्बर`,
  `जानेवारी फेब्रुवारी मार्च एप्रिल मे जून जुलै ऑगस्ट सप्टेंबर ऑक्टोबर नोव्हेंबर डिसेंबर`,
  `january february march april may june july august september october november december`,
  `jan feb mar apr may jun jul aug sep oct nov dec`,
  `ಜನವರಿ ಫೆಬ್ರವರಿ ಮಾರ್ಚ್ ಏಪ್ರಿಲ್ ಮೇ ಜೂನ್ ಜುಲೈ ಆಗಸ್ಟ್ ಸೆಪ್ಟೆಂಬರ್ ಅಕ್ಟೋಬರ್ ನವೆಂಬರ್ ಡಿಸೆಂಬರ್`,
  `ஜனவரி பிப்ரவரி மார்ச் ஏப்ரல் மே ஜூன் ஜூலை ஆகஸ்ட் செப்டம்பர் அக்டோபர் நவம்பர் டிசம்பர்`,
  `జనవరి ఫిబ్రవరి మార్చి ఏప్రిల్ మే జూన్ జూలై ఆగస్టు సెప్టెంబర్ అక్టోబర్ నవంబర్ డిసెంబర్`,
  `জানুয়ারি ফেব্রুয়ারি মার্চ এপ্রিল মে জুন জুলাই আগস্ট সেপ্টেম্বর অক্টোবর নভেম্বর ডিসেম্বর`,
].flatMap((list) => list.split(' ').map((word, index): [number, string] => [index + 1, normalizeWord(word)]));
const monthOf = (word: string) => monthNames.find(([, name]) => name === word)?.[0];
/** A day of the month said as a number ("2", "दो", "बीस"), 1–31. */
const dayNumber = (word: string | undefined) => {
  if (!word) return undefined;
  const value = /^\d{1,2}$/.test(word) ? Number(word) : smallNumbers.get(word);
  return value && value >= 1 && value <= 31 ? value : undefined;
};
const rangeJoin = new Set(['से', 'se', 'to', 'till', 'तक', 'tak', 'ते', '-', '–']);
const dayWords = new Set(['दिन', 'din', 'days', 'ದಿನ', 'दिवस']);
const agoWords = new Set(['पहले', 'pehle', 'pahle', 'ago', 'before', 'back', 'ಹಿಂದೆ', 'आधी', 'पूर्वी', 'আগে', 'முன்பு', 'క్రితం']);
const dateWords = new Set(['तारीख', 'तारीख़', 'tarikh', 'tareekh', 'date', 'ತಾರೀಖು', 'तारखेपर्यंत', 'तारीखेपासून']);

function shiftDate(day: string, delta: number) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

const weekdayOf = (word: string) => weekdayNames.find(([, name]) => word.startsWith(normalizeWord(name)))?.[0];

/**
 * "सोमवार से शनिवार", "1 से 6 तारीख", "6 दिन काम किया": the work days a sentence covers (oldest first), never in the
 * future, at most 31, and the sentence without those words. Null when the sentence names one day.
 */
export function workDayRange(text: string, today: string): { days: string[]; rest: string } | null {
  const raw = text.slice(0, 4096).split(/\s+/).filter(Boolean);
  const words = raw.map((word) => normalizeWord(word.replace(/[,.।!?]/g, '')));
  const drop = (from: number, to: number) => raw.filter((_, index) => index < from || index > to).join(' ');
  // Weekday to weekday, in the most recent such week.
  for (let i = 0; i < words.length; i++) {
    const start = weekdayOf(words[i]);
    if (start === undefined) continue;
    for (let j = i + 1; j <= Math.min(i + 3, words.length - 1); j++) {
      const end = weekdayOf(words[j]);
      if (end === undefined) continue;
      if (j > i + 1 && !words.slice(i + 1, j).every((word) => rangeJoin.has(word))) break;
      const todayIndex = new Date(today + 'T00:00:00Z').getUTCDay();
      const last = shiftDate(today, -((todayIndex - end + 7) % 7));
      const length = (end - start + 7) % 7 + 1;
      const days = Array.from({ length }, (_, k) => shiftDate(last, k - length + 1));
      const tail = words[j + 1] && rangeJoin.has(words[j + 1]) ? j + 1 : j;
      return length >= 2 ? { days, rest: drop(i, tail) } : null;
    }
  }
  // Date to date of this month (or last month when that is still ahead), with a date word nearby.
  for (let i = 0; i + 2 < words.length; i++) {
    if (!/^\d{1,2}$/.test(words[i]) || !rangeJoin.has(words[i + 1]) || !/^\d{1,2}$/.test(words[i + 2])) continue;
    const near = [words[i - 1], words[i + 3], words[i + 4]].some((word) => word && dateWords.has(word));
    if (!near) continue;
    const from = Number(words[i]);
    const to = Number(words[i + 2]);
    if (from < 1 || to > 31 || from >= to) return null;
    let month = today.slice(0, 7);
    if (to > Number(today.slice(8, 10))) month = shiftDate(month + '-01', -1).slice(0, 7);
    const days = Array.from({ length: to - from + 1 }, (_, k) => `${month}-${String(from + k).padStart(2, '0')}`)
      .filter((day) => !Number.isNaN(Date.parse(day + 'T00:00:00Z')) && new Date(day + 'T00:00:00Z').toISOString().slice(0, 10) === day);
    const first = words[i - 1] && dateWords.has(words[i - 1]) ? i - 1 : i;
    let last = i + 2;
    while (last + 1 < words.length && (dateWords.has(words[last + 1]) || rangeJoin.has(words[last + 1]))) last++;
    return days.length >= 2 ? { days, rest: drop(first, last) } : null;
  }
  // "N days" of work: the last N days up to today.
  if (!has(words, kw.work)) return null;
  for (let i = 0; i + 1 < words.length; i++) {
    // "2 दिन पहले" is a day two days ago, not two days of work.
    if (!dayWords.has(words[i + 1]) || agoWords.has(words[i + 2] ?? '')) continue;
    const count = /^\d{1,2}$/.test(words[i]) ? Number(words[i]) : smallNumbers.get(words[i]);
    if (!count || count < 2 || count > 31) continue;
    return { days: Array.from({ length: count }, (_, k) => shiftDate(today, k - count + 1)), rest: drop(i, i + 1) };
  }
  return null;
}

export function understandAll(text: string, options: Options & { today: string }): VoiceCommand[] {
  // Several days of work for one employer: one entry per day, all shown together before one Confirm.
  const range = workDayRange(text, options.today);
  if (range) {
    const each = understand(range.rest, options);
    if (each.intent === 'RECORD_WORK') return range.days.map((day) => ({ ...each, date_ref: day }));
  }
  const single = understand(text, options);
  const employers = options.employers ?? [];
  const limited = text.slice(0, 4096);
  const pieces = limited.split(/\s*(?:(?<!\d),|,(?!\d)|[;।]|\s(?:और|aur|and|ಮತ್ತು|फिर|then)\s)\s*/i).filter((piece) => piece.trim());
  // Join pieces that name no employer onto the one before, so each part is about one employer.
  const parts: string[] = [];
  for (const piece of pieces) {
    if (namedEmployer(piece, employers) || !parts.length) parts.push(piece);
    else parts[parts.length - 1] += ' और ' + piece;
  }
  const named = parts.map((part) => namedEmployer(part, employers));
  if (parts.length < 2 || named.some((employer) => !employer) || new Set(named.map((employer) => employer!.name)).size < 2) return [single];

  const commands: VoiceCommand[] = [];
  let date: string | null = null;
  for (const part of parts) {
    let parsed = parseUtterance(part, options);
    const before = commands[commands.length - 1];
    if (!recordIntents.has(parsed.intent) && before && carryWord[before.intent]) {
      parsed = parseUtterance(part + ' ' + carryWord[before.intent], options);
    }
    if (!recordIntents.has(parsed.intent)) return [single];
    date = parsed.date_ref ?? date;
    const checked = voiceCommand.safeParse({ ...parsed, date_ref: parsed.date_ref ?? date });
    if (!checked.success) return [single];
    commands.push(checked.data);
  }
  // Resolve each date as `understand` does; a part said "कल" lends it to the parts that said none.
  const first = commands.find((command) => command.date_ref)?.date_ref ?? null;
  const resolved = commands.map((command) => {
    const day = diaryDate(command.date_ref ?? first, options.today);
    return day ? { ...command, date_ref: day, employer_name: command.employer_name?.trim().slice(0, 80) || null } : null;
  });
  return resolved.every(Boolean) ? resolved as VoiceCommand[] : [single];
}
