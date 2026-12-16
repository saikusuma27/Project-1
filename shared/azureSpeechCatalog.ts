export type AzureLocale = {
  code: string;
  language: string;
  fastTranscription: boolean;
  customSpeech: boolean;
  pronunciationCustomization: boolean;
  llmSpeechTranslation: boolean;
};

const localePairs = [
  ["af-ZA", "Afrikaans (South Africa)"], ["am-ET", "Amharic (Ethiopia)"], ["ar-AE", "Arabic (United Arab Emirates)"], ["ar-BH", "Arabic (Bahrain)"],
  ["ar-DZ", "Arabic (Algeria)"], ["ar-EG", "Arabic (Egypt)"], ["ar-IL", "Arabic (Israel)"], ["ar-IQ", "Arabic (Iraq)"], ["ar-JO", "Arabic (Jordan)"],
  ["ar-KW", "Arabic (Kuwait)"], ["ar-LB", "Arabic (Lebanon)"], ["ar-LY", "Arabic (Libya)"], ["ar-MA", "Arabic (Morocco)"], ["ar-OM", "Arabic (Oman)"],
  ["ar-PS", "Arabic (Palestinian Authority)"], ["ar-QA", "Arabic (Qatar)"], ["ar-SA", "Arabic (Saudi Arabia)"], ["ar-SY", "Arabic (Syria)"],
  ["ar-TN", "Arabic (Tunisia)"], ["ar-YE", "Arabic (Yemen)"], ["as-IN", "Assamese (India)"], ["az-AZ", "Azerbaijani (Latin, Azerbaijan)"],
  ["bg-BG", "Bulgarian (Bulgaria)"], ["bn-IN", "Bengali (India)"], ["brx-IN", "Bodo (India)"], ["bs-BA", "Bosnian (Bosnia and Herzegovina)"], ["ca-ES", "Catalan"],
  ["cs-CZ", "Czech (Czechia)"], ["cy-GB", "Welsh (United Kingdom)"], ["da-DK", "Danish (Denmark)"], ["de-AT", "German (Austria)"],
  ["de-CH", "German (Switzerland)"], ["de-DE", "German (Germany)"], ["el-GR", "Greek (Greece)"], ["en-AU", "English (Australia)"],
  ["en-CA", "English (Canada)"], ["en-GB", "English (United Kingdom)"], ["en-GH", "English (Ghana)"], ["en-HK", "English (Hong Kong SAR)"],
  ["en-IE", "English (Ireland)"], ["en-IN", "English (India)"], ["en-KE", "English (Kenya)"], ["en-NG", "English (Nigeria)"],
  ["en-NZ", "English (New Zealand)"], ["en-PH", "English (Philippines)"], ["en-SG", "English (Singapore)"], ["en-TZ", "English (Tanzania)"],
  ["en-US", "English (United States)"], ["en-ZA", "English (South Africa)"], ["es-AR", "Spanish (Argentina)"], ["es-BO", "Spanish (Bolivia)"],
  ["es-CL", "Spanish (Chile)"], ["es-CO", "Spanish (Colombia)"], ["es-CR", "Spanish (Costa Rica)"], ["es-CU", "Spanish (Cuba)"],
  ["es-DO", "Spanish (Dominican Republic)"], ["es-EC", "Spanish (Ecuador)"], ["es-ES", "Spanish (Spain)"], ["es-GQ", "Spanish (Equatorial Guinea)"],
  ["es-GT", "Spanish (Guatemala)"], ["es-HN", "Spanish (Honduras)"], ["es-MX", "Spanish (Mexico)"], ["es-NI", "Spanish (Nicaragua)"],
  ["es-PA", "Spanish (Panama)"], ["es-PE", "Spanish (Peru)"], ["es-PR", "Spanish (Puerto Rico)"], ["es-PY", "Spanish (Paraguay)"],
  ["es-SV", "Spanish (El Salvador)"], ["es-US", "Spanish (United States)"], ["es-UY", "Spanish (Uruguay)"], ["es-VE", "Spanish (Venezuela)"],
  ["et-EE", "Estonian (Estonia)"], ["eu-ES", "Basque"], ["fa-IR", "Persian (Iran)"], ["fi-FI", "Finnish (Finland)"],
  ["doi-IN", "Dogri (India)"], ["fil-PH", "Filipino (Philippines)"], ["fr-BE", "French (Belgium)"], ["fr-CA", "French (Canada)"], ["fr-CH", "French (Switzerland)"],
  ["fr-FR", "French (France)"], ["ga-IE", "Irish (Ireland)"], ["gl-ES", "Galician"], ["gom-IN", "Konkani (India)"], ["gu-IN", "Gujarati (India)"],
  ["he-IL", "Hebrew (Israel)"], ["hi-IN", "Hindi (India)"], ["hr-HR", "Croatian (Croatia)"], ["hu-HU", "Hungarian (Hungary)"],
  ["hy-AM", "Armenian (Armenia)"], ["id-ID", "Indonesian (Indonesia)"], ["is-IS", "Icelandic (Iceland)"], ["it-CH", "Italian (Switzerland)"],
  ["it-IT", "Italian (Italy)"], ["ja-JP", "Japanese (Japan)"], ["jv-ID", "Javanese (Latin, Indonesia)"], ["ka-GE", "Georgian (Georgia)"],
  ["kk-KZ", "Kazakh (Kazakhstan)"], ["km-KH", "Khmer (Cambodia)"], ["kn-IN", "Kannada (India)"], ["ko-KR", "Korean (Korea)"], ["ks-IN", "Kashmiri (India)"],
  ["lo-LA", "Lao (Laos)"], ["lt-LT", "Lithuanian (Lithuania)"], ["lv-LV", "Latvian (Latvia)"], ["mai-IN", "Maithili (India)"], ["mk-MK", "Macedonian (North Macedonia)"],
  ["ml-IN", "Malayalam (India)"], ["mni-IN", "Manipuri / Meitei (India)"], ["mn-MN", "Mongolian (Mongolia)"], ["mr-IN", "Marathi (India)"], ["ms-MY", "Malay (Malaysia)"],
  ["mt-MT", "Maltese (Malta)"], ["my-MM", "Burmese (Myanmar)"], ["nb-NO", "Norwegian Bokmal (Norway)"], ["ne-NP", "Nepali (Nepal)"],
  ["nl-BE", "Dutch (Belgium)"], ["nl-NL", "Dutch (Netherlands)"], ["or-IN", "Odia (India)"], ["pa-IN", "Punjabi (India)"],
  ["pl-PL", "Polish (Poland)"], ["ps-AF", "Pashto (Afghanistan)"], ["pt-BR", "Portuguese (Brazil)"], ["pt-PT", "Portuguese (Portugal)"],
  ["ro-RO", "Romanian (Romania)"], ["ru-RU", "Russian (Russia)"], ["sat-IN", "Santali (India)"], ["sd-IN", "Sindhi (India)"], ["si-LK", "Sinhala (Sri Lanka)"], ["sk-SK", "Slovak (Slovakia)"],
  ["sl-SI", "Slovenian (Slovenia)"], ["so-SO", "Somali (Somalia)"], ["sq-AL", "Albanian (Albania)"], ["sr-RS", "Serbian (Cyrillic, Serbia)"],
  ["sv-SE", "Swedish (Sweden)"], ["sw-KE", "Kiswahili (Kenya)"], ["sw-TZ", "Kiswahili (Tanzania)"], ["ta-IN", "Tamil (India)"],
  ["te-IN", "Telugu (India)"], ["th-TH", "Thai (Thailand)"], ["tr-TR", "Turkish (Turkiye)"], ["uk-UA", "Ukrainian (Ukraine)"],
  ["ur-IN", "Urdu (India)"], ["uz-UZ", "Uzbek (Latin, Uzbekistan)"], ["vi-VN", "Vietnamese (Vietnam)"], ["wuu-CN", "Chinese (Wu, Simplified)"],
  ["yue-CN", "Chinese (Cantonese, Simplified)"], ["zh-CN", "Chinese (Mandarin, Simplified)"], ["zh-CN-shandong", "Chinese (Jilu Mandarin, Simplified)"],
  ["zh-CN-sichuan", "Chinese (Southwestern Mandarin, Simplified)"], ["zh-HK", "Chinese (Cantonese, Traditional)"], ["zh-TW", "Chinese (Taiwanese Mandarin, Traditional)"],
  ["zu-ZA", "Zulu (South Africa)"],
] as const;

const fastTranscriptionCodes = new Set([
  "af-ZA","am-ET","ar-AE","ar-BH","ar-EG","ar-IL","ar-IQ","ar-JO","ar-KW","ar-LB","ar-LY","ar-OM","ar-PS","ar-QA","ar-SA","ar-SY","az-AZ","bg-BG","bn-IN","ca-ES","cs-CZ","cy-GB","da-DK","de-AT","de-CH","de-DE","en-AU","en-CA","en-GB","en-GH","en-HK","en-IE","en-IN","en-KE","en-NG","en-NZ","en-PH","en-SG","en-TZ","en-US","en-ZA","es-AR","es-BO","es-CL","es-CO","es-CR","es-CU","es-DO","es-EC","es-ES","es-GQ","es-GT","es-HN","es-MX","es-NI","es-PA","es-PE","es-PR","es-PY","es-SV","es-US","es-UY","es-VE","et-EE","eu-ES","fa-IR","fi-FI","fil-PH","fr-FR","ga-IE","gl-ES","he-IL","hi-IN","hr-HR","hu-HU","hy-AM","id-ID","is-IS","it-IT","ja-JP","jv-ID","ka-GE","kk-KZ","ko-KR","lo-LA","lt-LT","lv-LV","mk-MK","ml-IN","mn-MN","mr-IN","ms-MY","mt-MT","my-MM","nb-NO","nl-NL","pl-PL","ps-AF","pt-BR","pt-PT","ro-RO","ru-RU","sk-SK","sl-SI","so-SO","sq-AL","sr-RS","sv-SE","sw-KE","ta-IN","te-IN","th-TH","tr-TR","uk-UA","ur-IN","uz-UZ","vi-VN","zh-CN","zh-HK","zh-TW","zu-ZA"
]);

const pronunciationCustomizationCodes = new Set([
  "ca-ES","cs-CZ","da-DK","de-AT","de-CH","de-DE","en-AU","en-CA","en-GB","en-GH","en-HK","en-IE","en-IN","en-KE","en-NG","en-NZ","en-PH","en-SG","en-TZ","en-US","en-ZA","es-AR","es-BO","es-CL","es-CO","es-CR","es-CU","es-DO","es-EC","es-ES","es-GT","es-HN","es-MX","es-NI","es-PA","es-PE","es-PR","es-PY","es-SV","es-US","es-UY","es-VE","et-EE","fi-FI","fil-PH","fr-CA","fr-CH","fr-FR","ga-IE","hr-HR","hu-HU","id-ID","it-IT","lt-LT","lv-LV","nl-NL","pl-PL","pt-BR","pt-PT","ro-RO","sk-SK","sl-SI","sv-SE"
]);

const llmSpeechBaseLanguages = new Set(["de","en","es","fr","it","ja","ko","pt","zh"]);
const customSpeechCodes = new Set([
  "af-ZA","am-ET","ar-AE","ar-BH","ar-DZ","ar-EG","ar-IL","ar-IQ","ar-JO","ar-KW","ar-LB","ar-LY","ar-MA","ar-OM","ar-PS","ar-QA","ar-SA","ar-SY","ar-TN","ar-YE",
  "as-IN","az-AZ","bg-BG","bn-IN","bs-BA","ca-ES","cs-CZ","cy-GB","da-DK","de-AT","de-CH","de-DE","el-GR","en-AU","en-CA","en-GB","en-GH","en-HK","en-IE","en-IN","en-KE","en-NG","en-NZ","en-PH","en-SG","en-TZ","en-US","en-ZA","es-AR","es-BO","es-CL","es-CO","es-CR","es-CU","es-DO","es-EC","es-ES","es-GQ","es-GT","es-HN","es-MX","es-NI","es-PA","es-PE","es-PR","es-PY","es-SV","es-US","es-UY","es-VE","et-EE","eu-ES","fa-IR","fi-FI","fil-PH","fr-BE","fr-CA","fr-CH","fr-FR","ga-IE","gl-ES","gu-IN","he-IL","hi-IN","hr-HR","hu-HU","hy-AM","id-ID","is-IS","it-CH","it-IT","ja-JP","jv-ID","ka-GE","kk-KZ","km-KH","kn-IN","ko-KR","lo-LA","lt-LT","lv-LV","mk-MK","ml-IN","mn-MN","mr-IN","ms-MY","mt-MT","my-MM","nb-NO","ne-NP","nl-BE","nl-NL","or-IN","pa-IN","pl-PL","ps-AF","pt-BR","pt-PT","ro-RO","ru-RU","si-LK","sk-SK","sl-SI","so-SO","sq-AL","sr-RS","sv-SE","sw-KE","sw-TZ","ta-IN","te-IN","th-TH","tr-TR","uk-UA","ur-IN","uz-UZ","vi-VN","wuu-CN","yue-CN","zh-CN","zh-CN-shandong","zh-CN-sichuan","zh-HK","zh-TW","zu-ZA"
]);

export const azureSpeechLocales: AzureLocale[] = localePairs.map(([code, language]) => ({
  code,
  language,
  fastTranscription: fastTranscriptionCodes.has(code),
  customSpeech: customSpeechCodes.has(code),
  pronunciationCustomization: pronunciationCustomizationCodes.has(code),
  llmSpeechTranslation: llmSpeechBaseLanguages.has(code.split("-")[0]),
}));

export const azureSpeechLocaleCodes = azureSpeechLocales.map((item) => item.code);

const localeMap = new Map(azureSpeechLocales.map((item) => [item.code, item]));

export function findAzureLocale(code: string) {
  return localeMap.get(code);
}

export function baseLanguageFromLocale(locale: string) {
  return locale.split("-")[0].toLowerCase();
}