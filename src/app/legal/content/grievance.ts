import { COMPANY, PRODUCT } from "@/lib/company";
import { GRIEVANCE_CONTACT, mail, PLACE, type LegalDoc } from "./doc";

export const grievance: LegalDoc = {
  path: "/legal/grievance",
  title: "Grievance redressal",
  description: `How to complain about ${PRODUCT.name} or the use of your personal data, and what happens next.`,
  summary: [
    `Write to ${mail(COMPANY.grievanceEmail)}.`,
    "We confirm that we have received your complaint within 2 working days and aim to resolve it within 30 days.",
    "If it is about personal data and you are not satisfied, you can go to the Data Protection Board of India once its process is available.",
  ],
  sections: [
    {
      id: "contact",
      title: "Whom to contact",
      clauses: [
        `${GRIEVANCE_CONTACT}. Email: ${mail(COMPANY.grievanceEmail)}. Place: ${COMPANY.registeredAddress ?? PLACE}.`,
        "You can use this contact for questions about how your personal data is processed, to use your rights, to report unlawful content or misuse, or to complain about our service.",
        "If your complaint is about a call, message or listing from an estate agency, please contact that agency first, because it decides whom it contacts and is responsible for your data. If you do not know how to reach it, write to us and we will pass your complaint on.",
      ],
    },
    {
      id: "include",
      title: "What to include",
      clauses: [
        "Tell us your name and how to reach you, what happened and when, the agency or account concerned, and what you would like us to do. Add a copy of the message, page address or phone number if you have it.",
        "Do not send identity documents unless we ask for them. We ask only if we cannot confirm who you are in another way.",
        "You may write in English, Hindi or Tamil. There is no charge.",
      ],
    },
    {
      id: "timeline",
      title: "What happens next",
      clauses: [
        {
          text: "These are the time limits we work to. If a law sets a shorter time for your kind of complaint, we follow the law.",
          table: {
            head: ["Step", "Time from receiving your complaint"],
            rows: [
              ["We confirm receipt and give you a reference", "Within 2 working days"],
              ["We tell you the result, with reasons", "Normally within 30 days"],
              ["Longest time, for a complex matter, with an explanation of the delay", "90 days"],
            ],
          },
        },
        "We keep a record of the complaint and of what we did, so that we can show that we dealt with it.",
      ],
    },
    {
      id: "escalate",
      title: "If you are not satisfied",
      clauses: [
        "Reply to our answer and ask for a review. Someone senior looks at it again and answers within 15 days.",
        "If the matter is about personal data for which we are responsible, you may complain to the Data Protection Board of India under the Digital Personal Data Protection Act, 2023, once the relevant provisions are in force and its complaint process is open. That Act expects you to use our process first.",
        "For unwanted commercial calls or messages, you can also complain to your telecom operator, for example through the 1909 service or the TRAI DND app.",
        "This page does not take away any other right to go to an authority, a consumer commission or a court.",
      ],
    },
  ],
};
