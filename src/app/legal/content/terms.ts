import { COMPANY, PRODUCT } from "@/lib/company";
import { mail, PARTY, type LegalDoc } from "./doc";

const KB = COMPANY.name;

export const terms: LegalDoc = {
  path: "/legal/terms",
  title: "Terms of Service",
  description: `The contract between ${KB} and agencies that use ${PRODUCT.name}.`,
  summary: [
    "We license the product to your agency. We own the software; you own your data.",
    "You decide whom to call and message, so consent, DND checks, DLT registration, RERA rules and recording notices are your responsibility. The product gives you tools for them.",
    "Paid plans renew until you cancel. Fees already paid are refunded only in the cases listed in [[fees]].",
    "Our total liability is capped at the fees you paid in the previous 12 months. Some liability cannot be limited by law, and we do not try to.",
    "When you leave, you have 30 days to ask for a copy of your data.",
    "Disputes go first to a conversation, then to arbitration in Chennai under Indian law.",
  ],
  sections: [
    {
      id: "parties",
      title: "The agreement",
      clauses: [
        `These Terms are a contract between ${PARTY} ("**${KB}**", "**we**", "**us**") and the agency or other business that accepts them (the "**Customer**", "**you**").`,
        "The person who accepts for a Customer confirms that they are at least 18 years old and are authorised to bind it. In a workspace, its owner and administrators accept for the Customer. Any other invited person accepts these Terms and the Acceptable Use Policy only as they apply to users, and does not bind the Customer.",
        {
          text: "The agreement is made up of the documents below. If they conflict, the one higher in the list applies.",
          items: [
            "An order form or agreement signed by both parties, or a plan you choose in the product (an \"**Order**\"). A plan chosen in the product sets only the plan, the price and the limits.",
            "The [Data Processing Agreement](/legal/data-processing), for personal data we process for you.",
            "These Terms.",
            "The [Acceptable Use Policy](/legal/acceptable-use).",
          ],
        },
        "The [Privacy Policy](/legal/privacy) explains how we use personal data for our own purposes. It is a notice, not a term you have to agree to.",
        "The Service is supplied for business use. Nothing in these Terms removes a right that a person has as a consumer under law that cannot be waived.",
      ],
    },
    {
      id: "definitions",
      title: "Definitions",
      clauses: [
        {
          text: "In these Terms:",
          items: [
            `"**Service**" means the ${PRODUCT.name} software, including its web application, public pages, website widget, API and documentation, as a Hosted Service or as Self-Hosted Software.`,
            `"**Hosted Service**" means the Service run by ${KB}.`,
            "\"**Self-Hosted Software**\" means a copy of the software that you, or someone acting for you, run on infrastructure you control.",
            "\"**Customer Data**\" means data that you, your Users, your customers or your connected services put into the Service, including leads, messages, call recordings and transcripts, listings and documents, and results produced from it for you.",
            "\"**User**\" means a person you allow to use your workspace.",
            "\"**Third-Party Service**\" means a service supplied by someone else that works with the Service, such as telephony, messaging, artificial intelligence, email, sign-in or payment services.",
            "\"**AI Features**\" means features that use a language model or a statistical model, including the voice agent, the message assistant, summaries, scoring, predictions and written suggestions.",
            "\"**Fees**\" means the amounts payable under an Order.",
          ],
        },
      ],
    },
    {
      id: "licence",
      title: "Your right to use the Service",
      clauses: [
        "While the agreement is in force and Fees that are due are paid, we grant you a limited, non-exclusive, non-transferable right to use the Hosted Service for your own business, within the limits of your plan, and to let your Users do so. You may not sublicense it. You may place the lead form and widget on websites you control and connect your own systems through the API.",
        {
          text: "Except as [[licence.1]], an Order or the law allows, you must not, and must not let others:",
          items: [
            "copy, modify, translate or create derivative works of the Service;",
            "sell, rent, lend or resell the Service, or run it for others as a bureau or service;",
            "decompile, disassemble or otherwise try to obtain source code that we have not published;",
            "use the Service to build a competing product, or publish benchmarks of it without our written consent;",
            "bypass plan limits, rate limits or security measures, or access another customer's workspace;",
            "remove or hide ownership, copyright or licence notices.",
          ],
        },
        "Restrictions in [[licence.2]] do not apply to acts that the law permits and does not let a contract prevent. They also do not limit rights you have under an open-source licence that covers a component of the Service. Those components are listed on the [Licences](/legal/licences) page.",
        "We license the Service; we do not sell it. All rights we do not expressly grant stay with us and our licensors.",
      ],
    },
    {
      id: "ip",
      title: "Ownership and feedback",
      clauses: [
        `${KB} and its licensors own the Service, its source and object code, design, documentation, trained general models, and all improvements to them, whoever suggested them.`,
        "You own Customer Data as between you and us. You give us a non-exclusive right to host, copy, transmit, display and otherwise process it, only to provide, secure and support the Service for you, to follow your instructions, and to comply with law.",
        "If you send us ideas or feedback about the Service, you give us a perpetual, worldwide, royalty-free, transferable licence to use them for any purpose, without a duty to pay or credit you. The licence does not lapse if it is not used, and section 19(4) of the Copyright Act, 1957 does not apply to it. Feedback does not include Customer Data.",
        "We may produce operational statistics about how the Service performs and is used, provided they do not identify you, your customers or any person. We do not use Customer Data to train models that are shared with other customers.",
        `The names ${KB} and ${PRODUCT.name} and their logos are ours. These Terms do not give you a right to use them, except to state truthfully that you use the product.`,
      ],
    },
    {
      id: "accounts",
      title: "Accounts and security",
      clauses: [
        "Give accurate account information and keep it up to date. Each User needs their own account. Accounts must not be shared.",
        "You choose who may use your workspace and what role they have. You are responsible for what is done through your Users' accounts, your API keys, your portal links and your single sign-on provider, except to the extent that we caused the loss by breaching the agreement.",
        `Keep passwords, API keys and portal links secret, and remove Users who leave. Tell us at ${mail(COMPANY.email)} without delay if you think an account or key has been misused.`,
        "Users must be at least 18 years old.",
      ],
    },
    {
      id: "responsibilities",
      title: "What your agency is responsible for",
      clauses: [
        "You decide what data to collect, whom to contact, on which channel, when and with what words. For the purposes of law you are the sender of every message and the maker of every call sent or placed through your workspace, including automated ones, and you are the Data Fiduciary of your customers' personal data.",
        {
          text: "For calls and messages, you must follow the Telecom Commercial Communications Customer Preference Regulations, 2018 as amended, and other telecom and messaging rules that apply. That includes:",
          items: [
            "holding valid consent, or another lawful basis, for each person and channel, and being able to prove it;",
            "checking numbers against the customer preference (DND) register where required. **The Service does not do this check for you;**",
            "registering as a sender, with your headers and templates, on the distributed ledger (DLT) platforms where required;",
            "using numbers from the number series that the rules prescribe for the type of call;",
            "following the additional rules for automated and artificial-voice calls;",
            "honouring opt-outs promptly, including those you receive outside the Service.",
          ],
        },
        "Outbound AI calls and click-to-call calls placed through the Service are recorded in your telephony account, unless you switch recording off in Settings. The built-in greeting for AI calls gives your agency's name and says that the caller is speaking to an automated assistant. While recording is on, it also says that the call is being recorded, and on click-to-call the customer hears a recording notice before being connected. Inbound AI calls are not recorded as audio, but a transcript is kept, and the greeting says so while recording is on. Transcripts of AI calls are kept even when recording is off. You must decide what the law requires you to disclose, check that these notices are sufficient for your calls, and not use the calling features where they are not.",
        "You are responsible for complying with the Real Estate (Regulation and Development) Act, 2016 and the rules made under it, including registration as an agent or promoter, showing registration numbers, and what may be advertised. You are responsible for the accuracy of your listings, prices, availability and claims.",
        "Give your own customers the privacy notice the law requires, and answer their requests. The Service provides consent records, opt-out keywords, quiet hours, a data rights page and retention settings. They are tools. Using them does not by itself make you compliant, and you must check that the settings suit you.",
        "The Service records payments, commissions and receipts that you enter. It does not hold, move or guarantee money between you and your customers or partners.",
        "Do not use the Service as the only place where you keep records you cannot afford to lose. Keep copies of what the law requires you to keep.",
      ],
    },
    {
      id: "third-party",
      title: "Third-party services",
      clauses: [
        "Some features work only with Third-Party Services, such as Twilio for calls, SMS and WhatsApp, Meta for WhatsApp and lead forms, Anthropic for language models, an email provider, Google or Microsoft for sign-in, and Stripe for payments.",
        "Where you connect a Third-Party Service with your own account or key, your contract for it is with that provider. You pay its charges and follow its terms and policies, and you instruct us to exchange Customer Data with it.",
        "We are not responsible for a Third-Party Service that you connect, for its charges, for its availability, or for what the provider does with data once it has received it. If a provider changes or withdraws its service, we may change or remove the feature that depends on it.",
        "Webhooks, exports and API access send Customer Data where you tell them to. You are responsible for the systems that receive it.",
      ],
    },
    {
      id: "ai",
      title: "AI features",
      clauses: [
        "AI Features can be wrong, incomplete or unsuitable. They may misunderstand speech, misstate facts, or produce similar output for different customers. Output is not legal, financial, valuation or other professional advice.",
        "Review output before you rely on it or publish it. Where you let AI Features act without review, for example to answer messages, place calls or propose visits, you choose to do so, supervise them, and are responsible for the result as you would be for a member of staff.",
        "Scores and predictions show likelihood based on past activity. Do not use them as the only basis for refusing a person housing, credit or a service, or for any other decision that significantly affects a person.",
        "As between you and us, output produced for you is Customer Data. We do not promise that output can be protected by copyright or that it does not resemble other material.",
        "You can switch AI Features off in the product. Some rely on Third-Party Services and stop when those are disconnected.",
      ],
    },
    {
      id: "plans",
      title: "Plans, trials and beta features",
      clauses: [
        "Plan features, prices and limits are shown in the product or in your Order. When a limit is reached, or a subscription or trial ends, the Service may stop adding users, leads and AI calls until you upgrade or renew.",
        "If we offer a free trial, it lasts for the period shown when you sign up. We may limit or end trials and other free use at any time. Free use is supplied without support commitments.",
        "We may offer features marked as beta, preview or demo. They may change or stop without notice and should not be used for important work. A demonstration environment may be reset, and its data deleted, at any time.",
        "We may improve or change the Service. If a change removes a main feature of a paid plan during a period you have paid for, we will tell you beforehand where we reasonably can, and [[fees.7]] applies.",
        "No service level, response time or uptime figure applies unless a signed Order states it.",
      ],
    },
    {
      id: "fees",
      title: "Fees, taxes and refunds",
      clauses: [
        "You must pay the Fees in your Order. Subscriptions are billed in advance and renew for the same period until cancelled. You can cancel at any time from the billing page or by writing to us. Cancellation takes effect at the end of the period already paid for.",
        "Card payments are taken by our payment provider under its own terms. You authorise us and the provider to charge the payment method you give for each renewal, subject to the mandate and notification rules of the Reserve Bank of India where they apply.",
        "Fees do not include taxes. Goods and services tax and other taxes are added where applicable. If the law requires you to deduct tax at source, you may do so if you give us the certificate in time. Otherwise you must pay without set-off or deduction.",
        "Charges for calls, messages, language models and other Third-Party Services are not included in the Fees unless the Order says so.",
        "If an undisputed amount is late, we may charge simple interest at 12% a year from the due date until payment, as a genuine estimate of our cost of the delay. This does not reduce any right we have under the Micro, Small and Medium Enterprises Development Act, 2006 where that Act applies to us.",
        "Tell us within 30 days of an invoice if you think it is wrong, so that we can correct it. Pay the part that is not disputed.",
        {
          text: "Fees already paid are not refundable, except that we refund the unused part of a prepaid period, in proportion to the time left, if:",
          items: [
            "you end the agreement because of our material breach under [[termination.2]];",
            "we end the agreement or stop the Service without a breach by you;",
            "you end it under [[changes.3]], or because we removed a main feature of your paid plan and did not offer a reasonable replacement; or",
            "the law requires a refund.",
          ],
        },
        "We may change prices for a renewal period by giving you at least 30 days' notice before it starts.",
      ],
    },
    {
      id: "suspension",
      title: "Suspension",
      clauses: [
        {
          text: "We may suspend all or part of your access, in proportion to the problem, if:",
          items: [
            "an undisputed amount is more than 15 days late and we have reminded you;",
            "we reasonably believe that you or your Users have breached the [Acceptable Use Policy](/legal/acceptable-use) or [[licence.2]];",
            "it is needed to stop harm to people, to the Service, to other customers or to a network; or",
            "an authority, a court or a Third-Party Service provider requires it.",
          ],
        },
        "Where we reasonably can, we tell you first and give you a chance to put things right. In an urgent case we tell you as soon as we can afterwards.",
        "We lift the suspension when the cause is resolved. Fees continue during a suspension that you caused. Suspension does not remove your right to ask for a copy of Customer Data, unless the law or an authority prevents us from giving it.",
      ],
    },
    {
      id: "confidentiality",
      title: "Confidentiality",
      clauses: [
        "Each party may receive information from the other that is marked confidential or that a reasonable person would treat as confidential. Customer Data is your confidential information. Unpublished source code, security details, pricing offers and product plans are ours.",
        "The party that receives confidential information must use it only for the agreement, protect it with reasonable care, and share it only with staff, advisers and contractors who need it and are bound to protect it.",
        "This does not cover information that is public without a breach, was already known, was independently developed, or was lawfully received from someone else. This exception does not apply to personal data.",
        "A party may disclose information that the law, a court or an authority requires. Where allowed, it first tells the other party.",
        "These duties continue for three years after the agreement ends, and for trade secrets and personal data for as long as they remain such or are held.",
      ],
    },
    {
      id: "data",
      title: "Personal data",
      clauses: [
        "Where we process personal data in Customer Data for you, the [Data Processing Agreement](/legal/data-processing) applies and forms part of these Terms. It is intended to be the contract that the Digital Personal Data Protection Act, 2023 (the \"**DPDP Act**\") requires between a Data Fiduciary and a Data Processor.",
        "The parties will follow the DPDP Act and the Digital Personal Data Protection Rules, 2025 as and when each provision is in force. Until then they will follow the law it replaces, including section 43A of the Information Technology Act, 2000 and the rules made under it.",
        "You confirm that you have the right to give us the Customer Data and that our processing of it on your instructions will not break the law.",
      ],
    },
    {
      id: "warranties",
      title: "Warranties",
      clauses: [
        "Each party confirms that it has the power to enter into the agreement.",
        "We will provide the Hosted Service with reasonable skill and care. If we do not, tell us and we will correct the fault within a reasonable time. If we cannot, you may end the affected part and receive a refund for the unused prepaid period.",
        "Apart from what the agreement expressly states, and to the extent the law allows, the Service is supplied \"as is\" and \"as available\". We exclude all other warranties and conditions, whether implied by law, custom or dealings, including those of merchantability, fitness for a particular purpose and quiet enjoyment.",
        "In particular, we do not promise that the Service will be uninterrupted or free of errors, that calls or messages will be delivered or answered, that you will gain leads, visits, sales or savings, or that using the Service makes you compliant with any law.",
      ],
    },
    {
      id: "indemnity",
      title: "Indemnities",
      clauses: [
        {
          text: `You will indemnify ${KB} and its personnel against losses, damages, penalties to the extent the law allows them to be recovered, and reasonable legal costs that arise from a claim by a third party, including a regulator, to the extent that it results from:`,
          items: [
            "calls, messages or content sent or published through your workspace, including claims about consent, DND, telecom, RERA or advertising rules;",
            "Customer Data, or your instructions about it, breaking the law or another person's rights;",
            "your use of the Service in breach of [[licence.2]] or the [Acceptable Use Policy](/legal/acceptable-use); or",
            "a dispute between you and your customers, Users, agents, owners or partners.",
          ],
        },
        "We will defend you against a third party's claim that the Service, used as the agreement allows, infringes its copyright, trade mark or trade secret in India, and we will pay the damages finally awarded or agreed by us in a settlement, up to the limit in [[liability.3]].",
        "[[indemnity.2]] does not apply to the extent that the claim results from Customer Data, Third-Party Services, open-source components under their own licences, changes not made by us, a combination with something we did not supply, or use after we told you to stop.",
        "If such a claim is made or seems likely, we may obtain the right for you to continue, change or replace the affected part, or end it and refund the unused prepaid period. Together with [[indemnity.2]], this is your only remedy for infringement claims, to the extent the law allows.",
        "The party that asks for an indemnity must tell the other promptly, let it control the defence and settlement, help at the other's cost, and take reasonable steps to reduce the loss. A settlement that admits fault or imposes a duty on the indemnified party needs its consent, which must not be unreasonably withheld. Delay reduces the indemnity only as far as it causes harm.",
        "An indemnity does not cover loss to the extent that the indemnified party caused it by its own breach, negligence or wilful misconduct.",
      ],
    },
    {
      id: "liability",
      title: "Limits on liability",
      clauses: [
        {
          text: "Nothing in the agreement limits or excludes:",
          items: [
            "liability for fraud, fraudulent misrepresentation or wilful misconduct;",
            "liability for death or personal injury caused by negligence;",
            "liability that the law does not allow to be limited or excluded, including duties owed directly to individuals or authorities under the DPDP Act;",
            "your duty to pay Fees;",
            "your liability for using our intellectual property outside the rights granted to you, or under [[indemnity.1]].",
          ],
        },
        "Subject to [[liability.1]], neither party is liable to the other for indirect or consequential loss, or for loss of profit, revenue, sales, commission, business opportunity, goodwill or expected savings, even if it knew that the loss was possible.",
        "Subject to [[liability.1]], our total liability for everything arising out of or connected with the agreement and the Service, whether in contract, tort (including negligence), under statute, under an indemnity or otherwise, is limited to the Fees you paid us for the Service in the 12 months before the event that first gave rise to the liability. If you paid no Fees in that period, the limit is INR 5,000.",
        "The limit applies to all claims together, including claims under the Data Processing Agreement and claims about our sub-processors. It is not increased by having more than one claim or more than one User.",
        "Subject to [[liability.1]], we are not liable for loss to the extent that it is caused by your breach, by a Third-Party Service you connected, by instructions you gave, by your settings, or by your failure to keep copies of records under [[responsibilities.7]].",
        "Each party must take reasonable steps to reduce its loss. Please tell us about a claim within 90 days of learning of it so that we can investigate while the facts are fresh. Late notice does not end your claim, and nothing in the agreement shortens a limitation period set by law.",
        "The Fees reflect this sharing of risk. The parties consider it reasonable between businesses, given that you control the data and the communications and can insure against or limit those risks.",
      ],
    },
    {
      id: "force-majeure",
      title: "Events outside a party's control",
      clauses: [
        "A party is not liable for delay or failure caused by an event it could not reasonably prevent, such as a natural disaster, epidemic, war, unrest, government action, strike not limited to its own staff, power or network failure, a large-scale cyber attack despite reasonable safeguards, or failure of a hosting, telecom or other provider.",
        "It must tell the other party, limit the effect and resume as soon as it reasonably can. This clause does not excuse payment for service already received or the duties in the Data Processing Agreement about security and breaches.",
        "If the event stops the main part of the Service for more than 45 days, either party may end the agreement by notice, and we refund the unused prepaid period.",
      ],
    },
    {
      id: "termination",
      title: "Term and termination",
      clauses: [
        "The agreement starts when you accept these Terms and continues until it is ended. You may end it at any time by cancelling your subscription and writing to us to close the workspace.",
        "Either party may end the agreement by written notice if the other commits a material breach and does not correct it within 15 days of being asked to, or at once if the breach cannot be corrected.",
        "We may end the agreement at once if you use the Service for a serious or repeated breach of the [Acceptable Use Policy](/legal/acceptable-use), or if continuing would be unlawful.",
        "We may end the agreement, or stop offering the Service, for any other reason by giving you at least 30 days' notice, and [[fees.7]] applies.",
        "When the agreement ends, your right to use the Service ends and amounts already due remain payable. Clauses that by their nature should continue do so, including those on ownership, confidentiality, indemnities, liability, your data after the agreement ends, and disputes.",
      ],
    },
    {
      id: "exit",
      title: "Your data after the agreement ends",
      clauses: [
        `For 30 days after the agreement ends you may ask us, at ${mail(COMPANY.email)}, for a copy of the Customer Data in the Hosted Service. We give it in a commonly used, machine-readable format, after checking that the request comes from you. You can also export individual customer records and use the API while your workspace is active.`,
        "After those 30 days we delete your workspace from the live Hosted Service within a further 60 days. Copies in backups, if any, are deleted when the backups expire.",
        "We may keep data for longer only as far as the law requires or allows, for example to meet a minimum retention period for data and logs, to keep tax records, or to establish or defend a legal claim. We keep such data separate and use it only for that purpose.",
        "These time limits do not apply to trial and demonstration environments that we tell you may be reset sooner, to a workspace we must delete sooner by law, or to Self-Hosted Software, where you hold the data.",
      ],
    },
    {
      id: "changes",
      title: "Changes to these Terms",
      clauses: [
        "We may change these Terms, the Data Processing Agreement and the Acceptable Use Policy, for example because the law, the Service or our costs change. Each version has a number and an effective date.",
        "We give at least 30 days' notice, in the product or by email, of a change that reduces your rights or adds to your duties in a material way. Changes that the law requires, that fix errors, or that only benefit you may take effect sooner. Once the notice period is over, we ask you to accept the new version in the product before you continue to use it.",
        "If you do not agree to a material change, you may end the agreement before it takes effect and receive a refund for the unused prepaid period. Until then the earlier version applies to you.",
        "A change does not apply to a dispute that arose before it took effect.",
      ],
    },
    {
      id: "self-hosted",
      title: "Self-hosted, embedded and white-label use",
      clauses: [
        `You may run Self-Hosted Software, embed the software in another product, or present it under your own brand only under an Order or licence signed by ${KB}. The fact that source code can be viewed in a public repository does not give anyone a licence to use it.`,
        "Where an Order allows it, we grant you a limited, non-exclusive, non-transferable licence, for the period in the Order, to install and run the software in object or source form for your own business, on the number of installations and for the number of users stated. You may make backup copies and may change configuration. You may change source code only if the Order allows it, and only for your own use. We own the original and the changes to it, to the extent they are derived from it, and you will sign what is reasonably needed to record that.",
        "[[licence.2]] applies to Self-Hosted Software. You must keep the copyright, licence and \"product of\" notices unless the Order says otherwise, and keep unpublished source code confidential.",
        "You operate Self-Hosted Software. You are responsible for its hosting, access control, encryption in transit, keys, updates, monitoring, backups and recovery, and for every Third-Party Service you connect. We hold no Customer Data from it. The Data Processing Agreement applies only if you give us access to personal data, for example for support.",
        "Not more than once in 12 months, and with at least 15 days' notice, we may ask you to confirm in writing how many installations and users you have. If we have reasonable grounds to doubt the answer, we or an independent auditor bound to confidentiality may check records and systems, during business hours, only as far as needed to verify compliance with the licence, and without access to your customers' personal data.",
        "If a check shows use beyond the licence, you must pay the Fees for that use at the prices in the Order or, if there are none, our prices at the time. You also pay the reasonable cost of the check if the shortfall is more than 5%.",
        "When the licence ends you must stop using the software, delete every copy, and confirm in writing that you have done so. Your data stays with you, and you may keep it running for up to 30 days only to export it.",
      ],
    },
    {
      id: "commercial",
      title: "Publicity, assignment and staff",
      clauses: [
        "Neither party may use the other's name or logo in marketing, or publish a case study about the other, without its prior written consent. Consent may be withdrawn for future use.",
        "You may not transfer the agreement without our written consent, which we will not unreasonably withhold for a transfer of your whole business to a buyer that accepts it and is not our competitor. We may transfer it to an affiliate, or to a person that takes over the business to which it relates, by notice to you, if your rights are not reduced. We may use subcontractors and remain responsible for their work.",
        "While the agreement is in force and for 12 months after it, neither party will actively solicit for employment a member of the other's staff with whom it worked closely under the agreement, without consent. General advertisements, and hiring a person who replies to one or who makes the first approach, are allowed.",
      ],
    },
    {
      id: "disputes",
      title: "Governing law and disputes",
      clauses: [
        "The laws of India govern the agreement and any dispute connected with it.",
        "A party that has a dispute must first send the other a written notice describing it. Senior representatives of both will try in good faith to resolve it within 30 days. This does not stop a party from acting sooner where a limitation period is about to end.",
        "A dispute that is not resolved in that way will be finally decided by arbitration under the Arbitration and Conciliation Act, 1996. There will be one arbitrator, appointed by agreement of both parties. If they do not agree within 30 days of a written request, the arbitrator will be appointed under section 11 of that Act. **Neither party may appoint the arbitrator alone.**",
        "The seat and legal place of arbitration is Chennai. The language is English. Hearings may be held by video. If the amount in dispute is INR 25 lakh or less, the parties agree to the fast track procedure in section 29B of that Act.",
        "Subject to [[disputes.3]], the courts at Chennai have exclusive jurisdiction, including over applications connected with the arbitration. Before, during or after the arbitration, either party may ask a competent court for interim relief, for example to protect intellectual property, confidential information or personal data.",
        "Nothing in this clause prevents a person from complaining to a regulator or other authority, including the Data Protection Board of India, or from using a remedy that the law does not allow a contract to exclude.",
      ],
    },
    {
      id: "notices",
      title: "Notices",
      clauses: [
        `Send notices to us at ${mail(COMPANY.email)}, with "Legal notice" in the subject line. We send notices to the email address of your workspace owner or show them in the product. Keep that address current.`,
        "A notice sent by email is treated as received on the next working day in Chennai, unless the sender receives a message that it was not delivered. A notice of arbitration or of a claim must also be sent by registered post or courier if the recipient has given a postal address for that purpose.",
      ],
    },
    {
      id: "electronic",
      title: "Electronic acceptance",
      clauses: [
        "You accept these Terms by ticking the box and continuing, in the product or at sign-up, by signing an Order that refers to them, or by any other clear act that shows agreement. The parties agree that a contract formed by electronic means is valid, as section 10A of the Information Technology Act, 2000 provides.",
        "When you accept, we record your account, email address, the version, the documents, the date and time, your IP address and your browser. You agree that this record may be used as evidence of acceptance, and either party may challenge its accuracy.",
        "You can print or save every document from this website. Please keep a copy of the version you accepted.",
      ],
    },
    {
      id: "general",
      title: "General",
      clauses: [
        "The agreement is the whole agreement between the parties about the Service and replaces earlier proposals and understandings about it. Your own purchase terms do not apply, even if we do not object to them. This does not exclude liability for fraud.",
        "If a court or tribunal finds a clause invalid or unenforceable, it is to be applied to the greatest extent the law allows and otherwise removed. The rest of the agreement continues.",
        "A party that delays in using a right does not give it up. A waiver must be in writing.",
        "The parties are independent businesses. The agreement does not create a partnership, agency, joint venture or employment. No one else may enforce it, except a permitted transferee.",
        "The English version of these documents is the authoritative one. Translations and summaries are for information only.",
        `${COMPANY.legalName} is the business name we use for these Terms. You may ask us at any time for the details needed to identify the legal person you are dealing with.`,
      ],
    },
  ],
};
