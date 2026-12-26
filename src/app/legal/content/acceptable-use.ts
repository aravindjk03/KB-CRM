import { COMPANY, PRODUCT } from "@/lib/company";
import { mail, type LegalDoc } from "./doc";

export const acceptableUse: LegalDoc = {
  path: "/legal/acceptable-use",
  title: "Acceptable Use Policy",
  description: `What you may not do with ${PRODUCT.name}, including the rules for calls and messages.`,
  summary: [
    "Contact only people who agreed or whom the law lets you contact, and stop when they ask.",
    "The product does not check the DND register for you. You must.",
    "No spam, deception, harassment, scraping or unlawful discrimination.",
    "Do not attack the service or copy it.",
  ],
  sections: [
    {
      id: "applies",
      title: "Who this applies to",
      clauses: [
        `This policy is part of the [Terms of Service](/legal/terms). It applies to every customer of ${PRODUCT.name} and to everyone who uses a customer's workspace. The customer is responsible for its users.`,
      ],
    },
    {
      id: "calls",
      title: "Calls and messages",
      clauses: [
        {
          text: "When you call or message people through the product, you must:",
          items: [
            "have consent for that person, that channel and that purpose, or another lawful basis, and keep proof of it;",
            "check the customer preference (DND) register where the rules require it, before you contact the person;",
            "use registered senders, headers and templates, and numbers from the correct number series, as the Telecom Regulatory Authority of India (TRAI) and your telecom provider require. Promotional calls and regulated service calls have their own number series;",
            "say who you are and why you are calling, and tell the person about recording or an automated voice where the law requires it;",
            "respect the permitted hours; and",
            "stop when a person asks, on every channel the request covers, and record the opt-out.",
          ],
        },
        {
          text: "You must not:",
          items: [
            "send unsolicited bulk messages, or buy, rent or harvest contact lists;",
            "mark someone as having given consent when they have not, or remove an opt-out to contact them again without fresh consent;",
            "hide or fake a caller's identity or number, or imitate another person, business or public authority;",
            "call or message repeatedly to annoy, pressure or threaten anyone;",
            "use the voice agent for emergency services, debt collection threats, political campaigning or surveys unrelated to your business; or",
            "break the policies of the telephony, messaging or AI provider you use.",
          ],
        },
      ],
    },
    {
      id: "property",
      title: "Property business",
      clauses: [
        "Do not publish listings that are false, misleading, not authorised by the owner or promoter, or that lack a registration number or detail the law requires.",
        "Do not refuse, steer or offer worse terms to people in breach of the law on grounds such as religion, caste, sex, gender identity, disability, health status or place of birth. Do not use tags, notes, scores or AI features to do so.",
        "Do not use the product to hide the source of money, avoid tax, or carry out a transaction that the law forbids.",
      ],
    },
    {
      id: "people",
      title: "People and their data",
      clauses: [
        "Collect only what you need, keep it accurate, and use it only for the purpose you gave to the person.",
        "Do not track, profile or target advertising at children. Do not add a child's data unless a transaction needs it and the parent or guardian has given verifiable consent.",
        "Do not harass, stalk, threaten or defame anyone, or use tracking links or location check-ins to monitor a person without a lawful reason and proper notice.",
        "Do not upload content that is obscene, incites violence or hatred, infringes someone's rights, or is otherwise unlawful.",
      ],
    },
    {
      id: "service",
      title: "Protecting the service",
      clauses: [
        {
          text: "You must not:",
          items: [
            "scrape or copy the product, its pages or another customer's listings by automated means, except through the API with your own key, or as a search engine that follows our robots file;",
            "access data or accounts that are not yours, or test or bypass security. If you find a weakness, tell us privately and give us reasonable time to fix it. We will not take action against good-faith research that harms no one, accesses no more data than needed and is reported to us without delay;",
            "introduce malware, overload the service or avoid its limits;",
            "decompile or reverse engineer the product, except where the law or an open-source licence for a component gives you that right;",
            "resell the product or share accounts; or",
            "try to make AI features ignore their safety instructions, or present their output as the work of a qualified professional.",
          ],
        },
      ],
    },
    {
      id: "breach",
      title: "If this policy is broken",
      clauses: [
        "We may ask you to stop, remove content, or suspend or end access, as the [Terms](/legal/terms#suspension) describe. We act in proportion to the harm, and tell you why unless the law forbids it.",
        "We may report unlawful activity to the authorities where the law requires or allows it.",
        `To report misuse, write to ${mail(COMPANY.grievanceEmail)}. Include the agency's name, what happened and when, and a copy of the message or the number that called you, if you have it.`,
      ],
    },
  ],
};
