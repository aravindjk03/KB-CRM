import { COMPANY, PRODUCT } from "@/lib/company";
import { mail, PARTY, type LegalDoc } from "./doc";

const KB = COMPANY.name;

export const dataProcessing: LegalDoc = {
  path: "/legal/data-processing",
  title: "Data Processing Agreement",
  description: `How ${KB} processes the personal data of an agency's customers on the agency's behalf.`,
  summary: [
    "For your customers' data you are the Data Fiduciary and we are your Data Processor. We act on your instructions.",
    "We list the security measures that are really in the product, and say what is not covered.",
    "We tell you about a confirmed breach without undue delay and within 48 hours.",
    "We give 15 days' notice before adding a sub-processor, and you can object.",
    "If you run the software yourself, you hold the data and most of this does not apply.",
  ],
  sections: [
    {
      id: "scope",
      title: "Parties, roles and scope",
      clauses: [
        `This Data Processing Agreement ("**DPA**") is between ${PARTY} ("**${KB}**", "**we**") and the Customer named in the [Terms of Service](/legal/terms) ("**you**"). It is part of the Terms, and words defined there have the same meaning here.`,
        "It applies when we process personal data contained in Customer Data for you (\"**Customer Personal Data**\"). You are the Data Fiduciary and we are the Data Processor, as the Digital Personal Data Protection Act, 2023 (\"**DPDP Act**\") uses those words. If you act for someone else, you confirm that they have authorised you to appoint us.",
        "It does not apply to data for which we are the Data Fiduciary, such as account and billing data. The [Privacy Policy](/legal/privacy) covers that.",
        "It does not apply to Self-Hosted Software, except while you give us access to personal data in it, for example for support.",
        "Each party follows the DPDP Act and the Rules made under it as and when they are in force, and until then the Information Technology Act, 2000 and its rules on personal data.",
      ],
    },
    {
      id: "instructions",
      title: "Your instructions",
      clauses: [
        "We process Customer Personal Data only to provide, secure and support the Service, on your documented instructions. Your instructions are the agreement, your settings and use of the Service, the connections you make to other services, and written requests that fit within the agreement.",
        "We may process it otherwise if the law requires. We tell you first unless the law forbids it.",
        "If we think that an instruction breaks the law, we tell you and may wait until you confirm or change it. We are not required to give you legal advice.",
        "We do not sell Customer Personal Data, use it for advertising, or use it to train models shared with other customers. The statistical models in the Service are trained separately for each agency, from that agency's own data, on the server that runs the Service. Some of them store how often words appear in your records.",
      ],
    },
    {
      id: "people",
      title: "Our people",
      clauses: [
        "We limit access to those who need it to run, secure or support the Service, and they are bound to keep it confidential.",
        "We open a workspace's customer records only when you ask for help that needs it, or when it is needed to fix a fault, deal with a security matter or follow the law.",
      ],
    },
    {
      id: "security",
      title: "Security measures",
      clauses: [
        {
          text: "We maintain reasonable security safeguards. In the Hosted Service these include:",
          items: [
            "encrypted connections (HTTPS) between browsers and the Service;",
            "every business record is tied to one agency, and queries are limited to that agency;",
            "role-based access, with agents limited to their own and unassigned leads, and optional single sign-on that an agency can require;",
            "passwords stored as bcrypt hashes and API keys as SHA-256 hashes; integration credentials encrypted with AES-256-GCM, with support for changing the key;",
            "sign-in lockout after repeated failures, and rate limits on public forms and sensitive actions;",
            "session cookies that scripts cannot read, checks that requests come from our own site, and sessions that end when a password is changed or a user is deactivated;",
            "signature checks on incoming webhooks, signed outgoing webhooks, and a block on webhook addresses inside private networks;",
            "type and size checks on uploaded documents, which are always downloaded and never opened inside the app, with uploads and downloads recorded;",
            "an audit trail of sign-ins, exports, erasures and other important actions; and",
            "automated tests and dependency checks before a release.",
          ],
        },
        "So that you can judge the risk: the application itself does not separately encrypt customer records, messages, transcripts and documents in the database. Encryption of the storage, and the timing and retention of backups, depend on the hosting provider and plan in use. Ask us for the current arrangement before you store data for which you need a particular level of protection. Do not assume that we hold an independent security certification unless we have confirmed it in writing.",
        "We may change these measures if the overall level of protection is not materially reduced.",
        "You are responsible for the settings and people under your control, including roles, strong passwords or single sign-on, API keys, portal links, connected services, and retention periods.",
      ],
    },
    {
      id: "sub-processors",
      title: "Sub-processors",
      clauses: [
        "You authorise us to use the sub-processors on the [Sub-processors](/legal/sub-processors) page for the purposes stated there.",
        "We use a sub-processor only under a valid contract that requires it to protect the data to a standard that is suited to its role and consistent with this DPA. Subject to the limits in the Terms, we are responsible to you for a sub-processor's failure as for our own.",
        "We tell workspace owners, in the product or by email, at least 15 days before a new sub-processor starts to process Customer Personal Data. In an emergency that threatens security or availability we may act sooner and tell you as soon as we can.",
        "You may object within those 15 days on reasonable grounds related to data protection. We will discuss it in good faith. If we cannot offer a reasonable solution, you may end the affected part of the Service and receive a refund for the unused prepaid period.",
        "A provider that you connect with your own account or key, such as a telephony, messaging, language model, email or sign-in provider, or a system that receives your webhooks, is your own processor and not our sub-processor. You need your own contract with it.",
      ],
    },
    {
      id: "transfers",
      title: "Transfers outside India",
      clauses: [
        "The Hosted Service stores Customer Personal Data in Singapore. You instruct us to transfer it there, and to the places where the sub-processors and the providers you connect work.",
        "If the Government restricts a transfer or sets conditions, we will work with you to comply. If that is not possible within a reasonable time, either party may end the affected part of the Service, and we refund the unused prepaid period.",
      ],
    },
    {
      id: "rights",
      title: "Requests from individuals",
      clauses: [
        "The Service lets you find, correct, export and anonymise a customer's record, and record or withdraw consent. It gives your customers a page where they can get a copy of their data or ask for deletion after confirming a one-time code, if a messaging or email channel is connected.",
        "If a person writes to us about data we hold for you, we pass the request to you without undue delay, tell the person that we have done so, and do not answer it ourselves unless you ask us to or the law requires it.",
        "If you need more help to answer a request, a grievance or a question from an authority, we give reasonable help. We may charge our reasonable cost if the help goes beyond the functions of the Service and we did not cause the need for it. We tell you the cost first.",
      ],
    },
    {
      id: "breach",
      title: "Personal data breaches",
      clauses: [
        "If we confirm a personal data breach that affects Customer Personal Data in our control, we tell you **without undue delay, and no later than 48 hours after we confirm it**. We do not wait until we know everything.",
        {
          text: "We tell you, as the information becomes available:",
          items: [
            "what happened, when, and the kind and approximate amount of data and people affected;",
            "the likely consequences;",
            "what we have done and will do to limit the harm and prevent it from happening again; and",
            "whom to contact.",
          ],
        },
        "This is meant to let you inform the people affected and the Data Protection Board of India in time. As the Data Fiduciary, that is your duty for Customer Personal Data. We give you reasonable help. We make the reports that the law requires from us, including to the Indian Computer Emergency Response Team.",
        "We send the notice to the email address of the workspace owner. A notice is not an admission of fault. Attempts that do not compromise data, such as blocked sign-ins or port scans, are not breaches.",
        `Tell us at ${mail(COMPANY.email)} without delay if you learn of a breach that involves the Service or your account.`,
      ],
    },
    {
      id: "deletion",
      title: "Retention, return and deletion",
      clauses: [
        "While your workspace is active, you control how long data is kept. The Service removes or anonymises lost leads, spam, call transcripts and message text automatically, after periods that you can change in Settings. You are responsible for choosing periods that suit your purpose and the law, including any minimum period the DPDP Rules set.",
        "Anonymising a customer record clears the name, phone, email, notes, tags, preferred areas, message text, call transcripts and summaries, visit feedback and check-in location. It also clears the customer's timeline entries, task titles and deal notes, the notifications and processing records that contain their details, and the customer details in the audit log, and it deletes attached documents. It keeps deal figures, dates and stages without the person's details. It does not search text that you wrote about the person in the records of other customers, properties, owners or partners.",
        "Call recordings are stored in the telephony account that placed the call, not in the Service. When a customer record is anonymised, or when the period you set for recordings ends, the Service removes its link and asks that account to delete the recording, and tries again if that fails. If it still fails, your administrators are notified. **If the account is no longer connected, or its credentials were removed or replaced, the Service cannot delete those recordings and you must delete them in that account.** The audit log shows when this is the case. Likewise, copies held by other services you connected, including the message logs of your telephony provider, must be deleted there.",
        "A completed deal is kept under a legal hold, by default for eight years, to support your duty to keep transaction records. You can change the period.",
        "When the agreement ends, we return a copy of Customer Personal Data if you ask within 30 days, and then delete it as [the Terms](/legal/terms#exit) describe. We require our sub-processors to delete it too. We keep only what the law requires us to keep, separately and for that purpose only. On request, we confirm deletion in writing.",
      ],
    },
    {
      id: "audit",
      title: "Information and audits",
      clauses: [
        "On request, and not more than once in 12 months, we answer reasonable written questions about our compliance with this DPA and share relevant summaries, such as our security report.",
        "If that does not reasonably show compliance, or after a confirmed breach that affected your data, or if an authority requires it, you may carry out an audit yourself or through an independent auditor who is bound to confidentiality and is not our competitor.",
        "An audit needs at least 30 days' notice, unless an authority sets a shorter time, and an agreed scope and plan. It takes place during business hours, without access to other customers' data or our unrelated confidential information, and without undue disruption. Audits of a hosting provider are limited to what that provider allows.",
        "Each party pays its own costs. You also pay our reasonable costs for more than one working day of support, unless the audit shows a material breach by us, which we will then correct without delay.",
      ],
    },
    {
      id: "customer",
      title: "Your duties",
      clauses: [
        "You are responsible for having a lawful basis for the data and its use, for giving notices and collecting consent, for the accuracy of the data, for answering your customers, and for the lawfulness of your calls and messages.",
        "Do not put data into the Service that it does not need. In particular, collect identity documents only where the law or the transaction requires them, and do not store full payment card numbers, passwords, biometric data or health data.",
        "The Service is not designed for children's data. If you must process it, for example because a child is a party to a transaction, you must obtain verifiable consent from the parent or guardian and must not track the child or target advertising at them.",
        "Tell us if you are, or become, a Significant Data Fiduciary, so that we can agree on what else is needed.",
      ],
    },
    {
      id: "general",
      title: "Liability, term and conflicts",
      clauses: [
        "The limits and exclusions of liability in the [Terms](/legal/terms#liability) apply to this DPA. They do not limit what either party owes directly to an individual or an authority under the law. Each party bears the penalties that an authority imposes on it for its own failure.",
        "This DPA lasts as long as we process Customer Personal Data for you.",
        "If this DPA and the Terms conflict about personal data, this DPA applies. Governing law, disputes and changes are dealt with in the Terms.",
      ],
    },
    {
      id: "annex",
      title: "Annex: details of the processing",
      clauses: [
        {
          text: "The processing covered by this DPA:",
          table: {
            head: ["Item", "Details"],
            rows: [
              ["Subject and purpose", `Providing ${PRODUCT.name}: capturing and managing enquiries, calling and messaging, arranging visits, tracking deals, payments, commissions and documents, reports, and support`],
              ["Duration", "The term of the agreement and the period for return and deletion after it"],
              ["Kinds of processing", "Collection, storage, organisation, scoring and prediction, transcription and summary, transmission to services you connect, export, anonymisation and deletion"],
              ["People", "Your enquirers, buyers, sellers, tenants and property owners, people who refer others, and your channel partners"],
              ["Contact and enquiry data", "Name, phone, email, preferred language, source, property needs, budget, whether a loan is needed, notes and tags"],
              ["Communication data", "Messages, call details, transcripts, summaries, tone and objections noted by AI Features, and links to recordings"],
              ["Activity data", "Opens of tracked links, site visits, feedback, and the location given when an agent checks in at a visit"],
              ["Transaction data", "Deals, prices, payment milestones and reference numbers, commissions, and uploaded documents, which may include identity documents and agreements"],
              ["Consent data", "Consent for each channel, do-not-contact status, and records of data requests"],
              ["Place of storage", "Singapore, for the Hosted Service"],
            ],
          },
        },
      ],
    },
  ],
};
