// Hindi and English text for every screen and spoken reply, shared by the web and mobile apps (rule 9).
import i18next from 'i18next';
import { demoStrings } from './strings.ts';
import { kannada } from './strings.kn.ts';
import { moreStrings } from './strings.more.ts';
import { nextStrings } from './strings.next.ts';
import { lawStrings } from './strings.law.ts';
import { uxStrings } from './strings.ux.ts';
import { plusStrings } from './strings.plus.ts';
import { plusStrings2 } from './strings.plus2.ts';
import { featStrings } from './strings.feat.ts';
import { mr1 } from './lang/mr1.ts';
import { mr2 } from './lang/mr2.ts';
import { ta1 } from './lang/ta1.ts';
import { ta2 } from './lang/ta2.ts';
import { te1 } from './lang/te1.ts';
import { te2 } from './lang/te2.ts';
import { bn1 } from './lang/bn1.ts';
import { bn2 } from './lang/bn2.ts';

export const errors = [
  'https', 'unsupported', 'permission', 'microphone', 'recording', 'configuration',
  'signInRequired', 'quota', 'audio', 'limit', 'upstream', 'emptyTranscript', 'connection',
  'parserConfiguration', 'parserFailed', 'transcriptLimit',
  'providerAuthentication', 'providerAccess', 'providerModel', 'providerBilling', 'providerRate',
  // Android: microphone refused once, refused for good (phone settings), or the phone's speech service not allowed.
  'micDenied', 'micSettings', 'speechService',
] as const;
export type VoiceError = typeof errors[number];

export const resources = {
  en: { translation: {
    ...demoStrings.en,
    ...moreStrings.en,
    ...nextStrings.en,
    ...lawStrings.en,
    ...uxStrings.en,
    ...plusStrings.en,
    ...featStrings.en,
    brand: 'MehnatMoney AI', language: 'Interface language', hindi: 'हिन्दी', english: 'English', kannada: 'ಕನ್ನಡ', title: 'Hindi voice test',
    instructions: 'Tap Record and speak in English for up to 30 seconds (choose हिन्दी above to speak Hindi). Your browser turns your speech into text, then you check the draft before anything is saved.',
    instructionsServer: 'Speak in English for up to 30 seconds (switch to हिन्दी above to speak Hindi). The voice service (OpenAI or Microsoft Foundry) transcribes your recording and can prepare a draft for review.',
    record: 'Record', stop: 'Stop',
    requesting: 'Waiting for microphone permission…', listening: 'Recording…',
    sending: 'Transcribing…', transcript: 'Transcript', parsing: 'Understanding what you said…',
    prepareVoice: 'Prepare draft', manualEntry: 'Enter manually',
    parserConfiguration: 'Voice drafts are waiting for server setup.',
    providerAuthentication: 'The voice provider rejected the server credentials. You can still enter this manually.',
    providerAccess: 'The server does not have access to the voice provider.',
    providerModel: 'The configured voice model is unavailable for this project.',
    providerBilling: 'The voice service has reached its credit or spending limit.',
    providerRate: 'The voice service is busy. Try again shortly.',
    parserFailed: 'Could not prepare a voice draft. Try again or enter it manually.',
    transcriptLimit: 'This transcript is too long. Try saying one entry at a time.',
    voiceClarify: 'Try again with the employer’s name, what happened, and the amount.',
    voiceUnknown: 'I couldn’t recognize a wage-diary request. Try an entry about work, wages, or payments.',
    voiceCancelled: 'Voice request cancelled.',
    voiceNoUndo: 'There is no entry to undo yet.',
    voiceEmployerMissing: 'I couldn’t match that employer. Try their name as it appears in the diary.',
    https: 'Open this page over HTTPS to use your microphone.',
    browserSpeechNote: 'Voice works in Chrome on Android and Safari on iPhone. Speech is turned into text by your browser’s speech service.',
    unsupported: 'Voice entry is not available in this browser. Use Chrome on Android or Safari on iPhone, or enter it by hand.',
    permission: 'Microphone access was denied. Allow it in your browser and try again.',
    microphone: 'Could not open the microphone. Check that it is available and try again.',
    recording: 'Could not process the recording. Try speaking again.',
    configuration: 'The transcription service is missing its setup. Check the test configuration.',
    signInRequired: 'Open your saved diary to use voice transcription.',
    voiceNeedsDiary: 'Voice entry works in a saved diary, because each recording is checked against your daily voice limit. The demo keeps entries in this tab only, so here you can enter them by hand.',
    voiceNoServer: 'Voice entry needs the saved diary, which is not set up on this copy of the app. You can still enter everything by hand.',
    quota: 'You have reached today’s voice request limit. Try again tomorrow.',
    audio: 'The server could not read the recording. Try recording again.',
    limit: 'The recording exceeds the 30-second limit.',
    upstream: 'OpenAI could not transcribe this recording. Try again.',
    emptyTranscript: 'No speech was transcribed. Speak clearly and try again.',
    connection: 'Could not reach the transcription service. Check your connection and try again.',
  } },
  hi: { translation: {
    ...demoStrings.hi,
    ...moreStrings.hi,
    ...nextStrings.hi,
    ...lawStrings.hi,
    ...uxStrings.hi,
    ...plusStrings.hi,
    ...featStrings.hi,
    brand: 'मेहनतमनी AI', language: 'इंटरफ़ेस की भाषा', hindi: 'हिन्दी', english: 'English', kannada: 'ಕನ್ನಡ', title: 'हिंदी आवाज़ परीक्षण',
    instructions: 'रिकॉर्ड दबाएँ और 30 सेकंड तक हिंदी में बोलें (अंग्रेज़ी के लिए ऊपर English चुनें)। आपका ब्राउज़र आपकी बात को लिखित रूप में बदलता है, फिर सहेजने से पहले आप मसौदा जाँचते हैं।',
    instructionsServer: '30 सेकंड तक हिंदी में बोलें (अंग्रेज़ी में बोलने के लिए ऊपर English चुनें)। आवाज़ सेवा (OpenAI या Microsoft Foundry) आपकी रिकॉर्डिंग को लिखित रूप में बदलती है और उससे जाँच के लिए मसौदा बना सकती है।',
    record: 'रिकॉर्ड करें', stop: 'रोकें',
    requesting: 'माइक्रोफ़ोन की अनुमति का इंतज़ार है…', listening: 'रिकॉर्डिंग हो रही है…',
    sending: 'आवाज़ को लिखित रूप में बदला जा रहा है…', transcript: 'आपने कहा', parsing: 'आपकी बात समझी जा रही है…',
    prepareVoice: 'मसौदा बनाएँ', manualEntry: 'खुद दर्ज करें',
    parserConfiguration: 'आवाज़ से मसौदा बनाने की सर्वर सेटिंग बाकी है।',
    providerAuthentication: 'आवाज़ सेवा ने सर्वर की पहचान स्वीकार नहीं की। आप खुद एंट्री दर्ज कर सकते हैं।',
    providerAccess: 'सर्वर को आवाज़ सेवा इस्तेमाल करने की अनुमति नहीं है।',
    providerModel: 'इस प्रोजेक्ट के लिए चुना गया मॉडल उपलब्ध नहीं है।',
    providerBilling: 'आवाज़ सेवा की क्रेडिट या खर्च सीमा पूरी हो गई है।',
    providerRate: 'आवाज़ सेवा अभी व्यस्त है। थोड़ी देर में फिर कोशिश करें।',
    parserFailed: 'आवाज़ से मसौदा नहीं बन सका। फिर कोशिश करें या खुद दर्ज करें।',
    transcriptLimit: 'बात बहुत लंबी है। एक बार में एक एंट्री बोलें।',
    voiceClarify: 'फिर बोलें। मालिक का नाम, क्या हुआ और कितनी राशि थी, ये बताएँ।',
    voiceUnknown: 'डायरी के लिए आपकी बात समझ नहीं आई। काम, मज़दूरी या भुगतान के बारे में बोलें।',
    voiceCancelled: 'आवाज़ का अनुरोध रद्द कर दिया गया।',
    voiceNoUndo: 'अभी रद्द करने के लिए कोई एंट्री नहीं है।',
    voiceEmployerMissing: 'मालिक का नाम नहीं मिला। डायरी में लिखा नाम बोलकर देखें।',
    https: 'माइक्रोफ़ोन इस्तेमाल करने के लिए यह पेज HTTPS पर खोलें।',
    browserSpeechNote: 'आवाज़ Android पर Chrome और iPhone पर Safari में काम करती है। बोली को लिखित रूप में आपके ब्राउज़र की आवाज़ सेवा बदलती है।',
    unsupported: 'इस ब्राउज़र में रिकॉर्डिंग उपलब्ध नहीं है। Android Chrome या iPhone Safari आज़माएँ।',
    permission: 'माइक्रोफ़ोन की अनुमति नहीं मिली। ब्राउज़र में अनुमति दें और फिर कोशिश करें।',
    microphone: 'माइक्रोफ़ोन चालू नहीं हुआ। जाँच करें और फिर कोशिश करें।',
    recording: 'रिकॉर्डिंग पढ़ी नहीं जा सकी। फिर से बोलकर देखें।',
    configuration: 'लिखित रूप में बदलने वाली सेवा की सेटिंग अधूरी है। परीक्षण की सेटिंग जाँचें।',
    signInRequired: 'आवाज़ को लिखित रूप में बदलने के लिए सहेजी गई डायरी खोलें।',
    voiceNeedsDiary: 'आवाज़ से एंट्री सहेजी गई डायरी में काम करती है, क्योंकि हर रिकॉर्डिंग आपकी रोज़ की आवाज़ सीमा से गिनी जाती है। डेमो की एंट्री सिर्फ़ इसी टैब में रहती हैं, इसलिए यहाँ आप खुद दर्ज कर सकते हैं।',
    voiceNoServer: 'आवाज़ से एंट्री के लिए सहेजी गई डायरी चाहिए, जो ऐप की इस कॉपी में सेट नहीं है। आप सब कुछ खुद दर्ज कर सकते हैं।',
    quota: 'आज की आवाज़ अनुरोध सीमा पूरी हो गई है। कल फिर कोशिश करें।',
    audio: 'सर्वर रिकॉर्डिंग नहीं पढ़ सका। फिर से रिकॉर्ड करें।',
    limit: 'रिकॉर्डिंग 30 सेकंड की सीमा से लंबी है।',
    upstream: 'OpenAI इस रिकॉर्डिंग को लिखित रूप में नहीं बदल सका। फिर कोशिश करें।',
    emptyTranscript: 'रिकॉर्डिंग से कोई शब्द नहीं मिला। साफ़ बोलकर फिर कोशिश करें।',
    connection: 'सेवा से संपर्क नहीं हो सका। इंटरनेट कनेक्शन जाँचें और फिर कोशिश करें।',
  } },
  kn: { translation: { ...kannada, ...moreStrings.kn, ...nextStrings.kn, ...lawStrings.kn, ...uxStrings.kn, ...plusStrings.kn, ...featStrings.kn } },
  mr: { translation: { ...mr1, ...mr2, ...plusStrings2.mr, ...featStrings.mr } },
  ta: { translation: { ...ta1, ...ta2, ...plusStrings2.ta, ...featStrings.ta } },
  te: { translation: { ...te1, ...te2, ...plusStrings2.te, ...featStrings.te } },
  bn: { translation: { ...bn1, ...bn2, ...plusStrings2.bn, ...featStrings.bn } },
};

export type { Language } from './format.ts';
import type { Language } from './format.ts';

/** Sets up i18next. React escapes rendered text, so values are not HTML-escaped here. */
export const languages: Language[] = ['hi', 'kn', 'ta', 'te', 'mr', 'bn', 'en'];
export const languageNames: Record<Language, string> = {
  hi: 'हिन्दी', kn: 'ಕನ್ನಡ', ta: 'தமிழ்', te: 'తెలుగు', mr: 'मराठी', bn: 'বাংলা', en: 'English',
};

export async function setupI18n(language: Language) {
  await i18next.init({ lng: language, fallbackLng: 'en', resources, interpolation: { escapeValue: false }, showSupportNotice: false });
}

export const t = i18next.t.bind(i18next);
export { i18next };
