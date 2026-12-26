/** Shape and default values of Organization.settings. Validation is in ./settings-schema. */
export type OrgSettings = {
  automation: {
    welcomeWhatsapp: boolean;
    welcomeSms: boolean;
    welcomeEmail: boolean;
    aiCallEnabled: boolean;
    aiCallDelaySeconds: number;
    retryMinutes: number[]; // retry schedule when the AI call is not answered
    quietHoursStart: number; // 0-23, local org time: no calls/messages after this
    quietHoursEnd: number; // no calls/messages before this
    hotLeadTransfer: boolean;
    hotScoreThreshold: number;
    intentAlertOpens: number; // tracked-link opens that trigger a "call now" alert
    reviveAfterDays: number;
    whatsappAutoReply: boolean;
    visitReminderHours: number;
    visitFeedbackHours: number;
  };
  ai: {
    agentName: string;
    persona: string;
    callLanguage: string; // BCP-47 for speech recognition, e.g. en-IN, hi-IN, en-US
    voice: string; // Twilio <Say> voice
    languages: string[];
    recordCalls: boolean; // Twilio audio recording of outbound AI calls and click-to-call; announced to the customer when on
  };
  templates: {
    welcomeWhatsapp: string;
    welcomeSms: string;
    welcomeEmailSubject: string;
    welcomeEmailBody: string;
    missedCall: string;
    visitReminder: string;
    visitFeedback: string;
  };
  routing: {
    strategy: "round_robin" | "area_match";
  };
  retention: {
    lostLeadAnonymizeDays: number; // anonymise lost leads after N days of inactivity (0 = never)
    spamDeleteDays: number;
    callRecordingDays: number; // delete recordings + transcripts
    messageDays: number; // redact message bodies
    legalHoldYears: number; // booked/won deals are kept this long before personal data can be removed
  };
  commissions: {
    agentPct: number; // default agent commission on a deal, % of value (0 = don't auto-create)
  };
  ml: {
    intentActions: boolean; // A1: act on inbound message intent
    autoExtract: boolean; // A2: fill budget/BHK/area from messages & notes
    winPredictor: boolean; // A4
    bestCallTime: boolean; // A5
    duplicateFinder: boolean; // A6
    noShowPredictor: boolean; // A9
    spamLearner: boolean; // A11
  };
  channels: {
    // Phone numbers are not secrets; stored in plain settings so inbound webhooks can resolve the tenant.
    twilioPhoneNumber?: string;
    twilioWhatsappNumber?: string;
    emailFrom?: string;
    // Calling code used for locally-written numbers (e.g. "91", "1", "971"); derived from the timezone if unset
    countryCode?: string;
  };
};

export const DEFAULT_SETTINGS: OrgSettings = {
  automation: {
    welcomeWhatsapp: true,
    welcomeSms: false,
    welcomeEmail: true,
    aiCallEnabled: true,
    aiCallDelaySeconds: 60,
    retryMinutes: [15, 120, 1440],
    quietHoursStart: 21,
    quietHoursEnd: 9,
    hotLeadTransfer: true,
    hotScoreThreshold: 75,
    intentAlertOpens: 3,
    reviveAfterDays: 60,
    whatsappAutoReply: true,
    visitReminderHours: 3,
    visitFeedbackHours: 2,
  },
  ai: {
    agentName: "Maya",
    persona:
      "a warm, professional property consultant. Speak briefly and naturally, one question at a time. Never invent prices or availability.",
    callLanguage: "en-IN",
    voice: "Polly.Raveena",
    languages: ["English"],
    recordCalls: true,
  },
  templates: {
    welcomeWhatsapp:
      "Hi {{name}}, thanks for your interest in {{agency}}. I'm {{agentName}}, your property assistant. Our consultant will call you shortly. Meanwhile, browse handpicked homes here: {{link}}",
    welcomeSms: "Hi {{name}}, thanks for contacting {{agency}}. We'll call you shortly. {{link}}",
    welcomeEmailSubject: "Welcome to {{agency}} — your property search starts here",
    welcomeEmailBody:
      "Hi {{name}},\n\nThank you for reaching out to {{agency}}. A consultant will contact you to understand what you're looking for.\n\nBrowse our current listings: {{link}}\n\nWarm regards,\n{{agency}}",
    missedCall:
      "Hi {{name}}, we just tried calling you from {{agency}} about your property enquiry. Reply with a good time to talk, or tap to see options: {{link}}",
    visitReminder:
      "Reminder: your site visit for {{property}} is at {{time}}. Location: {{address}}. Reply C to confirm or R to reschedule.",
    visitFeedback:
      "Hi {{name}}, thanks for visiting {{property}} today! How did you like it? Reply with a rating 1-5 or share your thoughts: {{link}}",
  },
  routing: { strategy: "area_match" },
  retention: { lostLeadAnonymizeDays: 730, spamDeleteDays: 30, callRecordingDays: 365, messageDays: 1095, legalHoldYears: 8 },
  commissions: { agentPct: 0 },
  ml: { intentActions: true, autoExtract: true, winPredictor: true, bestCallTime: true, duplicateFinder: true, noShowPredictor: true, spamLearner: true },
  channels: {},
};
