import { COMPANY, PRODUCT } from "@/lib/company";
import { mail, type LegalDoc } from "./doc";

const KB = COMPANY.name;

export const subProcessors: LegalDoc = {
  path: "/legal/sub-processors",
  title: "Sub-processors",
  description: `The companies that process data for the hosted ${PRODUCT.name} service, and the services an agency can connect.`,
  summary: [
    `${KB} uses one hosting provider, in Singapore, for the hosted service.`,
    "Calling, messaging, AI and email work through accounts that your agency connects. Those providers work for you, not for us.",
    "If you run the software yourself, we use no sub-processors for your data.",
  ],
  sections: [
    {
      id: "ours",
      title: `Used by ${KB}`,
      clauses: [
        {
          text: "This provider processes customer data for us whenever you use the hosted service.",
          table: {
            head: ["Provider", "What it does", "Data", "Location"],
            rows: [["**Render** (Render Services, Inc.)", "Runs the application and its database. Its network passes web traffic to the application", "All data in the hosted service, and server logs", "Application and database in Singapore. The company is based in the United States"]],
          },
        },
        {
          text: "This provider is used only for agencies on a paid plan, when card billing is switched on. It receives account and billing data, not your customers' records.",
          table: {
            head: ["Provider", "What it does", "Data", "Location"],
            rows: [["**Stripe**", "Takes subscription payments", "Agency name, billing email, plan and payment details that you enter on its page", "United States and other countries where Stripe works"]],
          },
        },
      ],
    },
    {
      id: "yours",
      title: "Connected by your agency",
      clauses: [
        {
          text: "Each of these is optional. Data goes to a provider only after your agency connects it or uses the feature. When you connect it with your own account or key, your contract is with the provider, and it processes the data for you.",
          table: {
            head: ["Provider", "Used for", "Data it receives"],
            rows: [
              ["**Twilio**, and the speech services it uses", "Calls, call recording, SMS and WhatsApp messages", "Phone numbers, what is said on calls, recordings, and message text"],
              ["**Meta** (WhatsApp and Lead Ads)", "WhatsApp delivery, and receiving enquiries from your lead forms", "Phone numbers, message text, and form answers"],
              ["**Anthropic**", "Language model for the voice agent, replies, summaries, parsing and written suggestions", "Names, enquiry details, messages, call text, notes, and listing details that the task needs"],
              ["**Your email provider** (SMTP)", "Sending email", "Names, email addresses and message text"],
              ["**Google** or **Microsoft**", "Sign-in for your team", "Your users' sign-in with that provider"],
              ["**Your own identity provider** (OpenID Connect)", "Sign-in for your team", "Your users' sign-in with that provider"],
              ["**Systems you choose** (webhooks and API)", "Sending events to your other software", "The lead, visit and deal data in each event"],
            ],
          },
        },
        `If ${KB} supplies the account or key for one of these services instead of you, that provider is our sub-processor. We tell affected agencies before that starts, as the [Data Processing Agreement](/legal/data-processing#sub-processors) requires, and add it to [[ours]].`,
        "The scores and predictions in the product run on the same server as the product. No outside provider receives data for them.",
      ],
    },
    {
      id: "changes",
      title: "Changes and objections",
      clauses: [
        "We tell workspace owners at least 15 days before a new sub-processor starts to process their customers' data. This page shows the current list, and the date at the top shows when it was last changed.",
        `To object, or to ask about a provider, write to ${mail(COMPANY.email)}.`,
      ],
    },
    {
      id: "self-hosted",
      title: "Self-hosted copies",
      clauses: [`If an agency runs ${PRODUCT.name} on its own servers, it chooses its own hosting and providers. ${KB} does not receive the data and has no sub-processors for it.`],
    },
  ],
};
