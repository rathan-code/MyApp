import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

/**
 * Language for the first screens (welcome, sign-in, setup). The rest of the app is in English for now.
 * Chosen on the welcome screen and saved to the profile.
 */
export type Lang = "en" | "te" | "hi";

/** The role picked on the welcome screen, used to pre-fill setup */
export const ROLE_KEY = "studiopass.pickedRole";

export const LANGS: { value: Lang; label: string }[] = [
  { value: "en", label: "English" },
  { value: "te", label: "తెలుగు" },
  { value: "hi", label: "हिंदी" },
];

const STRINGS = {
  tagline: {
    en: "Fees + attendance, sorted.",
    te: "ఫీజులు + హాజరు, సులువుగా.",
    hi: "फ़ीस + हाज़िरी, आसान।",
  },
  iRun: {
    en: "I run an academy",
    te: "నేను అకాడమీ నడుపుతున్నాను",
    hi: "मैं एकेडमी चलाता/चलाती हूँ",
  },
  iStudent: {
    en: "I'm a student",
    te: "నేను విద్యార్థిని",
    hi: "मैं छात्र/छात्रा हूँ",
  },
  iParent: {
    en: "I'm a parent",
    te: "నేను తల్లి/తండ్రిని",
    hi: "मैं अभिभावक हूँ",
  },
  haveAccount: {
    en: "I already have an account",
    te: "నాకు ఇప్పటికే ఖాతా ఉంది",
    hi: "मेरा खाता पहले से है",
  },
  logIn: { en: "Log in", te: "లాగిన్", hi: "लॉग इन" },
  enterPhone: {
    en: "Enter your phone number",
    te: "మీ ఫోన్ నంబర్ ఇవ్వండి",
    hi: "अपना फ़ोन नंबर डालें",
  },
  sendCodeNote: {
    en: "We'll send a 6-digit code by SMS.",
    te: "SMS ద్వారా 6 అంకెల కోడ్ పంపుతాము.",
    hi: "हम SMS से 6 अंकों का कोड भेजेंगे।",
  },
  mobile: { en: "Mobile number", te: "మొబైల్ నంబర్", hi: "मोबाइल नंबर" },
  sendCode: { en: "Send code", te: "కోడ్ పంపండి", hi: "कोड भेजें" },
  enterCode: { en: "Enter the code", te: "కోడ్ ఇవ్వండి", hi: "कोड डालें" },
  sentTo: { en: "Sent to", te: "పంపిన నంబర్", hi: "भेजा गया" },
  verify: {
    en: "Verify and continue",
    te: "ధృవీకరించి కొనసాగండి",
    hi: "जाँचें और आगे बढ़ें",
  },
  changeNumber: { en: "Change number", te: "నంబర్ మార్చండి", hi: "नंबर बदलें" },
  resendIn: { en: "Resend in", te: "మళ్లీ పంపడానికి", hi: "फिर से भेजें" },
  resend: { en: "Resend code", te: "కోడ్ మళ్లీ పంపండి", hi: "कोड फिर भेजें" },
  badPhone: {
    en: "Enter a 10-digit Indian mobile number.",
    te: "10 అంకెల మొబైల్ నంబర్ ఇవ్వండి.",
    hi: "10 अंकों का मोबाइल नंबर डालें।",
  },
  badCode: {
    en: "Enter the 6-digit code from the SMS.",
    te: "SMS లోని 6 అంకెల కోడ్ ఇవ్వండి.",
    hi: "SMS वाला 6 अंकों का कोड डालें।",
  },
  wrongCode: {
    en: "That code is wrong or has expired.",
    te: "కోడ్ తప్పు లేదా గడువు ముగిసింది.",
    hi: "कोड गलत है या उसकी समय-सीमा खत्म हो गई।",
  },
  setupTitle: { en: "Let's set you up", te: "మీ వివరాలు", hi: "आइए शुरू करें" },
  yourName: { en: "Your full name", te: "మీ పూర్తి పేరు", hi: "आपका पूरा नाम" },
  howUse: {
    en: "How will you use StudioPass?",
    te: "StudioPass ను ఎలా ఉపయోగిస్తారు?",
    hi: "आप StudioPass का उपयोग कैसे करेंगे?",
  },
  continue: { en: "Continue", te: "కొనసాగండి", hi: "आगे बढ़ें" },
  ownerDesc: {
    en: "Batches, fees, attendance and reminders",
    te: "బ్యాచ్‌లు, ఫీజులు, హాజరు, రిమైండర్లు",
    hi: "बैच, फ़ीस, हाज़िरी और रिमाइंडर",
  },
  studentDesc: {
    en: "Check in, pay fees, practise at home",
    te: "చెక్-ఇన్, ఫీజు చెల్లింపు, ఇంట్లో ప్రాక్టీస్",
    hi: "चेक-इन, फ़ीस भरें, घर पर अभ्यास",
  },
  parentDesc: {
    en: "Your child's attendance, fees and notices",
    te: "మీ పిల్లల హాజరు, ఫీజులు, నోటీసులు",
    hi: "बच्चे की हाज़िरी, फ़ीस और सूचनाएँ",
  },
  enterName: {
    en: "Enter your full name.",
    te: "మీ పూర్తి పేరు ఇవ్వండి.",
    hi: "अपना पूरा नाम डालें।",
  },
  pickRole: {
    en: "Choose how you will use StudioPass.",
    te: "మీరు ఎలా ఉపయోగిస్తారో ఎంచుకోండి.",
    hi: "चुनें कि आप कैसे उपयोग करेंगे।",
  },
  otherNumber: {
    en: "Use a different number",
    te: "వేరే నంబర్ వాడండి",
    hi: "दूसरा नंबर इस्तेमाल करें",
  },
} as const;

export type StringKey = keyof typeof STRINGS;

const KEY = "studiopass.lang";
let lang: Lang = "en";
const listeners = new Set<() => void>();

AsyncStorage.getItem(KEY)
  .then((v) => {
    if (v === "te" || v === "hi" || v === "en") setLang(v);
  })
  .catch(() => {});

export function setLang(next: Lang) {
  if (next === lang) return;
  lang = next;
  AsyncStorage.setItem(KEY, next).catch(() => {});
  listeners.forEach((l) => l());
}

export function useLang(): [Lang, (s: StringKey) => string] {
  const l = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => lang,
    () => lang,
  );
  return [l, (s) => STRINGS[s][l]];
}

export function currentLang(): Lang {
  return lang;
}

// The welcome screen comes first; sign-in opened on its own (a fresh visit) goes back to it
let seen = false;
export function markWelcomeSeen() {
  seen = true;
}
export function welcomeSeen() {
  return seen;
}
