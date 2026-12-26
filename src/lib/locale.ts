import type { Lead } from "@prisma/client";
import { DEFAULT_SETTINGS, getSettings, type OrgSettings } from "./settings";

/** Customer-facing language support: lead.language drives WhatsApp templates and the AI phone agent. */
export type CustomerLang = "en" | "hi" | "ta";

export function leadLang(lead: Pick<Lead, "language">): CustomerLang {
  const l = (lead.language || "").toLowerCase();
  if (l.startsWith("hi") || l.includes("hindi") || l.includes("हिन्दी")) return "hi";
  if (l.startsWith("ta") || l.includes("tamil") || l.includes("தமிழ்")) return "ta";
  return "en";
}

export const LANGUAGE_NAME: Record<CustomerLang, string> = { en: "English", hi: "Hindi", ta: "Tamil" };

/** Twilio speech recognition + TTS voice per language. */
export const VOICE: Record<Exclude<CustomerLang, "en">, { callLanguage: string; voice: string }> = {
  hi: { callLanguage: "hi-IN", voice: "Polly.Aditi" },
  ta: { callLanguage: "ta-IN", voice: "Google.ta-IN-Standard-A" },
};

type TemplateKey = keyof OrgSettings["templates"];

const LOCAL: Record<"hi" | "ta", Partial<Record<TemplateKey, string>>> = {
  hi: {
    welcomeWhatsapp:
      "नमस्ते {{name}}, {{agency}} में रुचि दिखाने के लिए धन्यवाद! मैं {{agentName}}, आपकी प्रॉपर्टी सहायक हूँ। हमारे सलाहकार जल्द ही आपको कॉल करेंगे। तब तक आपके लिए चुने गए घर यहाँ देखें: {{link}}",
    welcomeSms: "नमस्ते {{name}}, {{agency}} से संपर्क करने के लिए धन्यवाद। हम जल्द ही कॉल करेंगे। {{link}}",
    missedCall: "नमस्ते {{name}}, {{agency}} से हमने आपकी प्रॉपर्टी पूछताछ के बारे में कॉल किया था। बात करने का सही समय बताएँ, या विकल्प यहाँ देखें: {{link}}",
    visitReminder: "रिमाइंडर: {{property}} के लिए आपकी साइट विज़िट {{time}} पर है। स्थान: {{address}}। पुष्टि के लिए C या समय बदलने के लिए R भेजें।",
    visitFeedback: "नमस्ते {{name}}, आज {{property}} देखने आने के लिए धन्यवाद! आपको कैसा लगा? 1 से 5 तक रेटिंग भेजें या अपनी राय बताएँ: {{link}}",
  },
  ta: {
    welcomeWhatsapp:
      "வணக்கம் {{name}}, {{agency}}-இல் ஆர்வம் காட்டியதற்கு நன்றி! நான் {{agentName}}, உங்கள் சொத்து உதவியாளர். எங்கள் ஆலோசகர் விரைவில் உங்களை அழைப்பார். அதுவரை உங்களுக்காகத் தேர்ந்தெடுத்த வீடுகளை இங்கே பாருங்கள்: {{link}}",
    welcomeSms: "வணக்கம் {{name}}, {{agency}}-ஐத் தொடர்பு கொண்டதற்கு நன்றி. விரைவில் அழைக்கிறோம். {{link}}",
    missedCall: "வணக்கம் {{name}}, உங்கள் சொத்து விசாரணை குறித்து {{agency}}-இலிருந்து அழைத்தோம். பேச வசதியான நேரத்தைச் சொல்லுங்கள், அல்லது இங்கே பாருங்கள்: {{link}}",
    visitReminder: "நினைவூட்டல்: {{property}} தள வருகை {{time}} மணிக்கு. இடம்: {{address}}. உறுதிப்படுத்த C, நேரம் மாற்ற R அனுப்பவும்.",
    visitFeedback: "வணக்கம் {{name}}, இன்று {{property}}-ஐப் பார்வையிட்டதற்கு நன்றி! எப்படி இருந்தது? 1 முதல் 5 வரை மதிப்பீடு அனுப்பவும் அல்லது உங்கள் கருத்தைப் பகிரவும்: {{link}}",
  },
};

/**
 * The agency's own (customised) template always wins. If they kept the English default,
 * a Hindi/Tamil lead gets the built-in translation instead.
 */
export function templateFor(org: { settings: unknown }, lead: Pick<Lead, "language">, key: TemplateKey): string {
  const tpl = getSettings(org as never).templates[key];
  const lang = leadLang(lead);
  if (lang === "en" || tpl !== DEFAULT_SETTINGS.templates[key]) return tpl;
  return LOCAL[lang][key] ?? tpl;
}

/**
 * What the phone agent says. Every call opens by saying that this is an automated assistant; {notice} is the
 * sentence about recording, or nothing when Settings > Automations > recording is off. Outbound calls are
 * recorded as audio, inbound ones only as a transcript, so the two notices differ.
 */
const GREETING: Record<CustomerLang, { recorded: string; transcribed: string; bridgeNotice: string; outbound: string; inbound: string; noHear: string; voicemail: string; booked: string; transfer: string; callback: string }> = {
  en: {
    recorded: " This call is being recorded.",
    transcribed: " A written record of this call is kept.",
    bridgeNotice: "Hello, this is a call from {agency}. This call is being recorded. Connecting you now.",
    outbound: "Hi {first}, this is {agent}, an automated assistant calling from {agency}.{notice} You enquired about a property with us. Is this a good time to talk for two minutes?",
    inbound: "Hello, thank you for calling {agency}. I'm {agent}, an automated assistant.{notice} How can I help you with your property search today?",
    noHear: "Sorry, I didn't catch that. Could you say that again?",
    voicemail: "Hi {first}, this is {agent}, the automated assistant of {agency}, about your property enquiry. We'll send you a message on WhatsApp. Have a great day!",
    booked: "I've sent the details to you on WhatsApp. Thank you, and see you soon!",
    transfer: "Let me connect you to our senior consultant right now.",
    callback: "Our consultant will call you back within the hour. Thank you!",
  },
  hi: {
    recorded: " यह कॉल रिकॉर्ड की जा रही है।",
    transcribed: " इस कॉल का लिखित रिकॉर्ड रखा जाता है।",
    bridgeNotice: "नमस्ते, यह {agency} से कॉल है। यह कॉल रिकॉर्ड की जा रही है। आपको अभी जोड़ा जा रहा है।",
    outbound: "नमस्ते {first} जी, मैं {agent}, {agency} की ऑटोमेटेड असिस्टेंट बोल रही हूँ।{notice} आपने हमारे यहाँ एक प्रॉपर्टी के बारे में पूछताछ की थी। क्या अभी दो मिनट बात करने का सही समय है?",
    inbound: "नमस्ते, {agency} को कॉल करने के लिए धन्यवाद। मैं {agent}, ऑटोमेटेड असिस्टेंट हूँ।{notice} आज आपकी प्रॉपर्टी खोज में कैसे मदद करूँ?",
    noHear: "माफ़ कीजिए, मैं सुन नहीं पाई। क्या आप फिर से बता सकते हैं?",
    voicemail: "नमस्ते {first} जी, मैं {agent}, {agency} की ऑटोमेटेड असिस्टेंट, आपकी प्रॉपर्टी पूछताछ के बारे में बोल रही हूँ। हम आपको WhatsApp पर संदेश भेज रहे हैं। धन्यवाद!",
    booked: "मैंने विवरण आपको WhatsApp पर भेज दिया है। धन्यवाद, जल्द मिलते हैं!",
    transfer: "मैं आपको अभी हमारे वरिष्ठ सलाहकार से जोड़ती हूँ।",
    callback: "हमारे सलाहकार एक घंटे के भीतर आपको कॉल करेंगे। धन्यवाद!",
  },
  ta: {
    recorded: " இந்த அழைப்பு பதிவு செய்யப்படுகிறது.",
    transcribed: " இந்த அழைப்பின் எழுத்துப் பதிவு சேமிக்கப்படுகிறது.",
    bridgeNotice: "வணக்கம், இது {agency}-இலிருந்து வரும் அழைப்பு. இந்த அழைப்பு பதிவு செய்யப்படுகிறது. இப்போது உங்களை இணைக்கிறோம்.",
    outbound: "வணக்கம் {first}, நான் {agent}, {agency}-இன் தானியங்கி உதவியாளர் பேசுகிறேன்.{notice} நீங்கள் சமீபத்தில் ஒரு சொத்து பற்றி விசாரித்திருந்தீர்கள். இப்போது இரண்டு நிமிடம் பேச வசதியாக இருக்கிறதா?",
    inbound: "வணக்கம், {agency}-ஐ அழைத்ததற்கு நன்றி. நான் {agent}, தானியங்கி உதவியாளர்.{notice} உங்கள் சொத்துத் தேடலில் எப்படி உதவலாம்?",
    noHear: "மன்னிக்கவும், எனக்குக் கேட்கவில்லை. மீண்டும் சொல்ல முடியுமா?",
    voicemail: "வணக்கம் {first}, நான் {agent}, {agency}-இன் தானியங்கி உதவியாளர். உங்கள் சொத்து விசாரணை குறித்து அழைத்தேன். WhatsApp-இல் செய்தி அனுப்புகிறோம். நன்றி!",
    booked: "விவரங்களை உங்களுக்கு WhatsApp-இல் அனுப்பியுள்ளேன். நன்றி, விரைவில் சந்திப்போம்!",
    transfer: "உங்களை இப்போதே எங்கள் மூத்த ஆலோசகருடன் இணைக்கிறேன்.",
    callback: "எங்கள் ஆலோசகர் ஒரு மணி நேரத்திற்குள் உங்களை அழைப்பார். நன்றி!",
  },
};

export function phrase(lead: Pick<Lead, "language">, key: keyof (typeof GREETING)["en"], vars: Record<string, string>) {
  return GREETING[leadLang(lead)][key].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}

/** Per-call speech settings: the lead's language overrides the agency default. */
export function speechFor(org: { settings: unknown }, lead: Pick<Lead, "language">) {
  const s = getSettings(org as never).ai;
  const l = leadLang(lead);
  return l === "en" ? { callLanguage: s.callLanguage, voice: s.voice } : VOICE[l];
}
