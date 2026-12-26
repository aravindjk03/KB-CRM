/**
 * A1 — Inbound message intent classifier (Naive Bayes, ~100 KB, microseconds per message).
 * Starts from built-in multilingual examples and learns each agency's own wording from agent corrections.
 */
import { db } from "../db";
import { predictNB, trainNB, type NBModel } from "./text";
import { loadModel, saveModel } from "./store";

export const INTENTS = ["wants_visit", "price_question", "reschedule", "not_interested", "callback_request", "confirm", "other"] as const;
export type Intent = (typeof INTENTS)[number];

const SEED: Record<Intent, string[]> = {
  wants_visit: [
    "I want to see the flat", "can I visit this weekend", "book a site visit", "when can we come and see the property", "I would like to visit tomorrow",
    "show me the house on saturday", "can we schedule a visit", "site visit please", "dekhna hai flat", "kal visit kar sakte hai", "ghar dekhne aana hai",
    "मैं फ्लैट देखना चाहता हूँ", "कल साइट विज़िट कर सकते हैं", "घर देखने आना है", "வீட்டைப் பார்க்க வேண்டும்", "நாளை தளத்தைப் பார்க்கலாமா", "சனிக்கிழமை வந்து பார்க்கிறேன்",
  ],
  price_question: [
    "what is the price", "how much is it", "final price please", "is the price negotiable", "what is the rate per sqft", "any discount", "best price?", "price kya hai",
    "kitne ka hai", "rate kya chal raha", "कीमत क्या है", "कितने का है", "मोलभाव हो सकता है", "விலை என்ன", "எவ்வளவு", "தள்ளுபடி கிடைக்குமா", "சதுர அடிக்கு விலை",
  ],
  reschedule: [
    "can we reschedule", "I can't come today", "please change the visit time", "postpone the visit", "move it to next week", "R", "aaj nahi aa paunga", "time change karo",
    "visit kal kar dete hai", "आज नहीं आ पाऊँगा", "समय बदल दीजिए", "विज़िट आगे कर दें", "இன்று வர முடியாது", "நேரத்தை மாற்ற முடியுமா", "அடுத்த வாரம் வருகிறேன்",
  ],
  not_interested: [
    "not interested", "please don't call", "already bought", "I found another house", "no thanks", "not looking anymore", "budget doesn't match", "interest nahi hai",
    "mat call karo", "le liya already", "रुचि नहीं है", "मुझे नहीं चाहिए", "पहले ही खरीद लिया", "ஆர்வம் இல்லை", "வேண்டாம்", "ஏற்கனவே வாங்கிவிட்டேன்", "அழைக்க வேண்டாம்",
  ],
  callback_request: [
    "call me", "please call me back", "call me after 6", "can you call now", "give me a call", "busy now call later", "phone karo", "call back karna",
    "शाम को कॉल करें", "मुझे कॉल कीजिए", "बाद में फोन करना", "என்னை அழைக்கவும்", "மாலை அழைக்கவும்", "பிறகு போன் செய்யுங்கள்",
  ],
  confirm: [
    "C", "confirmed", "yes I will come", "ok see you", "done, coming", "sure, booked", "haan aa raha hoon", "pakka", "ठीक है आ जाऊँगा", "हाँ पक्का", "சரி வருகிறேன்", "உறுதி", "ஆம்",
  ],
  other: [
    "hi", "hello", "thanks", "good morning", "ok", "who is this", "send details", "is parking available", "how far is the metro", "school nearby?", "नमस्ते", "धन्यवाद",
    "वणक्कम", "வணக்கம்", "நன்றி", "parking hai kya", "lift hai?", "pet allowed?",
  ],
};

export function seedDocs() {
  return Object.entries(SEED).flatMap(([label, texts]) => texts.map((text) => ({ text, label })));
}

let seedModel: NBModel | null = null;

export async function trainIntent(organizationId: string) {
  const labelled = await db.message.findMany({
    where: { organizationId, direction: "INBOUND", intentLabel: { not: null }, body: { not: "[deleted]" } },
    select: { body: true, intentLabel: true },
    take: 5000,
    orderBy: { createdAt: "desc" },
  });
  // agency corrections count 3× so local wording wins over the generic seed
  const docs = [...seedDocs(), ...labelled.flatMap((m) => Array(3).fill({ text: m.body, label: m.intentLabel! }))];
  const model = trainNB(docs);
  await saveModel(organizationId, "intent", model, { examples: docs.length, agencyExamples: labelled.length });
  return { examples: docs.length, agencyExamples: labelled.length };
}

export async function classifyIntent(organizationId: string, text: string): Promise<{ intent: Intent; score: number }> {
  if (/^\s*(stop|unsubscribe)\s*$/i.test(text)) return { intent: "not_interested", score: 1 };
  if (/^\s*[cC]\s*$/.test(text)) return { intent: "confirm", score: 1 };
  if (/^\s*[rR]\s*$/.test(text)) return { intent: "reschedule", score: 1 };
  const model = (await loadModel<NBModel>(organizationId, "intent")) ?? (seedModel ??= trainNB(seedDocs()));
  const p = predictNB(model, text);
  return { intent: p.label as Intent, score: p.prob };
}
