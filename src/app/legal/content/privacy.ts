import { COMPANY, PRODUCT } from "@/lib/company";
import { GRIEVANCE_CONTACT, mail, PARTY, type LegalDoc } from "./doc";

const KB = COMPANY.name;

export const privacy: LegalDoc = {
  path: "/legal/privacy",
  title: "Privacy Policy",
  description: `What personal data ${KB} collects about ${PRODUCT.name} users and website visitors, why, and your rights.`,
  summary: [
    "This notice covers people who have an account, visit our pages or write to us. If you are a customer of an estate agency that uses the product, that agency is responsible for your data. See [[agency]].",
    "We collect what is needed to run your account, keep it secure, bill for it and answer you.",
    "We do not show advertising, use advertising or analytics cookies, or sell personal data.",
    `To see, correct or delete your data, or to complain, write to ${mail(COMPANY.grievanceEmail)}.`,
    "A short version in Hindi and Tamil is at the end.",
  ],
  sections: [
    {
      id: "who",
      title: "Who we are and what this covers",
      clauses: [
        `${PARTY} ("**${KB}**", "**we**") makes ${PRODUCT.name}. For the personal data described in this notice we decide why and how it is used, so we are the Data Fiduciary under the Digital Personal Data Protection Act, 2023 (the "**DPDP Act**").`,
        "This notice follows the standards of the DPDP Act and the Digital Personal Data Protection Rules, 2025. Their main duties come into force in stages. We apply each one at the latest when it is in force, and until then we also follow the Information Technology Act, 2000 and the rules on sensitive personal data made under it.",
        `If you use a copy of ${PRODUCT.name} that an agency or another business runs on its own servers, that business holds your account data, not us. This notice then applies only to what you send to us directly.`,
      ],
    },
    {
      id: "collect",
      title: "What we collect, why, and how long we keep it",
      clauses: [
        {
          text: "The table lists each kind of personal data in the hosted product. \"You provide it\" means that you give the data voluntarily for the stated purpose, which the DPDP Act treats as a legitimate use (section 7(a)). If you were invited by your agency, your agency gave us your name, email and role so that it could give you access.",
          table: {
            head: ["Data", "Purpose", "Basis", "Kept for"],
            rows: [
              ["**Account:** name, email, mobile number (optional at sign-up), role, languages, work areas, password in hashed form, and progress through the product tour", "To create your account, let you sign in, and route leads and calls to you", "You or your agency provide it", "The life of your agency's workspace, then deletion as in the [Terms](/legal/terms#exit)"],
              ["**Agency:** agency name, currency, time zone, logo and settings", "To set up the workspace and its public pages", "You provide it", "The life of the workspace, then as above"],
              ["**Sign-in with Google, Microsoft or your company:** the provider's identifier for you, name and email", "To sign you in without a separate password", "You provide it when you choose this method", "The life of the workspace, then as above"],
              ["**Sign-in history:** time, method, IP address, browser details, a device identifier and, if a location database is installed on our server, an approximate city and country", "To protect accounts and, where email is set up, to warn you about a sign-in from a new device", "You provide it by signing in. We also have a legal duty to keep reasonable security safeguards", "The life of the workspace, then as above"],
              ["**Audit trail:** important actions, with the name or email of the person, time and IP address", "Security, accountability and evidence of how data requests were handled", "As above", "The life of the workspace, then as above"],
              ["**Acceptance of legal documents:** account, email, version, documents, time, IP address and browser details", "To show who agreed to which version", "You provide it by accepting. We may also keep it for legal claims", "The life of the agreement and up to three years after it"],
              ["**Billing**, for paid plans: agency name, billing email, plan, subscription status and payment reference numbers. Card details are entered on the payment provider's page and we do not receive the full card number", "To take payment and keep accounts", "You provide it. Tax and accounting laws require some records", "As long as tax and accounting laws require, up to eight years"],
              ["**Messages to us:** your contact details and what you write", "To answer you and keep a record of the matter", "You provide it", "Up to three years after the matter is closed"],
              ["**Abuse protection:** IP address, email or phone number together with a counter", "To limit repeated sign-in attempts and automated misuse", "Legal duty to keep reasonable security safeguards", "Cleared automatically, normally within hours after the limit period ends"],
              ["**Server logs** of the hosting provider: IP address, page address, time and technical details", "To run, secure and repair the website", "As above", "The hosting provider's log period, or longer where the law requires"],
            ],
          },
        },
        "Once the rule on minimum retention is in force, we keep personal data, related traffic data and logs for at least one year from the processing, as that rule requires, even if the account is closed sooner. During that time we use them only for the purposes the rule names.",
        "You do not have to give us this data. Without the account and sign-in data, we cannot provide an account.",
        "We do not use this data to make decisions about you by automated means alone, and we do not build profiles for advertising.",
      ],
    },
    {
      id: "cookies",
      title: "Cookies",
      clauses: [
        {
          text: "The product sets only the cookies below. They are needed for functions you ask for, so we do not show a consent banner. The product does not use analytics or advertising cookies, and its fonts are served from our own server.",
          table: {
            head: ["Cookie", "Purpose", "Lasts"],
            rows: [
              ["pp_session", "Keeps you signed in", "30 days, or until you sign out"],
              ["pp_dev", "Recognises a device you have used, so that we can warn you about a new one. Set when you sign in", "2 years"],
              ["pp_lang", "Remembers your language. Set when you choose one", "1 year"],
              ["pp_sso", "Protects the steps of a single sign-on. Set only while you use it", "10 minutes"],
            ],
          },
        },
        "The setup guide in the product also stores one setting in your browser's local storage: whether you chose its small or full size. It stays in your browser until you clear it.",
        "You can delete or block cookies in your browser. If you block them you cannot stay signed in.",
        "If you go to another website from ours, such as a payment page or a sign-in provider, that website may set its own cookies under its own policy.",
      ],
    },
    {
      id: "share",
      title: "Whom we share data with",
      clauses: [
        {
          text: "We do not sell personal data. We share it only with:",
          items: [
            "your own agency: its owner and administrators can see account details, and actions recorded in the audit trail;",
            "service providers that process data for us, such as our hosting provider and, for paid plans, the payment provider. They are listed on the [Sub-processors](/legal/sub-processors) page, and we use them under a contract;",
            "professional advisers, where they need it and are bound to confidentiality;",
            "authorities and courts, where the law requires it; and",
            "a buyer or successor of the business to which this data relates, under the same protection and with notice to you.",
          ],
        },
        "You may ask us for a summary of the personal data shared about you and of the recipients.",
      ],
    },
    {
      id: "transfers",
      title: "Where data is stored",
      clauses: [
        "Our hosted service runs on servers in Singapore. Some providers process data in the United States and other countries. This means that your data is transferred outside India.",
        "The DPDP Act allows this unless the Government restricts transfers to a country. We follow any such restriction and any condition that applies to the transfer.",
      ],
    },
    {
      id: "security",
      title: "Security and breaches",
      clauses: [
        "We use safeguards suited to the risk, including encrypted connections, hashed passwords, encrypted integration credentials, separate access for each agency, role-based access, limits on repeated sign-in attempts and audit records. No system is completely secure.",
        "If a personal data breach affects you, we will tell you without delay, in plain language: what happened, what it may mean for you, what we are doing, what you can do and whom to contact. We also report to the Data Protection Board of India and other authorities as the law requires.",
        "Choose a strong password that you do not use elsewhere, and do not share it.",
      ],
    },
    {
      id: "rights",
      title: "Your rights and how to use them",
      clauses: [
        {
          text: "You may ask us to:",
          items: [
            "tell you what personal data about you we process, what we do with it, and with whom we have shared it;",
            "correct, complete or update it;",
            "erase it, when it is no longer needed for its purpose and no law requires us to keep it;",
            "stop using it for something you agreed to. Withdrawing consent is as easy as giving it, and does not affect what was done before;",
            "record a person you nominate to use your rights if you die or become unable to act; and",
            "look into a complaint.",
          ],
        },
        `Write to ${mail(COMPANY.grievanceEmail)} from the email address on your account. Say what you want and which account it is about. You can change your phone number and password yourself in Settings. We may ask for more information if we need to be sure who you are.`,
        "We answer as soon as we can and normally within 30 days. If a request is complex we may need longer, and we will tell you why. We will not take more than 90 days.",
        "If we erase your account data we cannot keep your account open. If your agency still uses the product, we may need to refer you to it first.",
        "The law also gives you duties. Do not impersonate anyone, hide important information, or make a false or frivolous complaint, and give only information that can be verified when you ask for a correction.",
      ],
    },
    {
      id: "children",
      title: "Children",
      clauses: [
        "The product is for business users aged 18 or over. We do not knowingly collect account data from children, and we do not track children or direct advertising at them.",
        "If you think that a child has given us data, tell us and we will delete it, unless the law requires otherwise.",
      ],
    },
    {
      id: "agency",
      title: "If you are a customer of an estate agency",
      clauses: [
        `Agencies use ${PRODUCT.name} to manage enquiries, calls, messages, visits and deals. The agency is the Data Fiduciary for that data and we process it on the agency's instructions, under the [Data Processing Agreement](/legal/data-processing).`,
        "Contact the agency to use your rights. Its public pages link to a data rights page where you can get a copy of your data, or ask for deletion, after confirming a one-time code. You can stop messages by replying STOP to a WhatsApp or SMS message.",
        "If you write to us instead, we pass your request to the agency and tell you that we have done so.",
      ],
    },
    {
      id: "changes",
      title: "Changes to this notice",
      clauses: [
        "We update this notice when our practice or the law changes. The version and date are at the top. We tell account holders about an important change in the product or by email before it applies.",
        "If we want to use your data for a new purpose that needs your consent, we will ask you separately.",
      ],
    },
    {
      id: "contact",
      title: "Contact and complaints",
      clauses: [
        `${GRIEVANCE_CONTACT}, ${mail(COMPANY.grievanceEmail)}, can answer questions about how we use personal data. The [Grievance](/legal/grievance) page explains the steps and time limits.`,
        "Please give us the chance to resolve your complaint first. If you are not satisfied, you may complain to the Data Protection Board of India once its complaint process is available to you. The Board publishes how to do that.",
      ],
    },
    {
      id: "hindi",
      title: "संक्षिप्त सूचना (हिन्दी)",
      lang: "hi",
      clauses: [
        "यह संक्षिप्त सूचना केवल जानकारी के लिए है। अंग्रेज़ी संस्करण ही प्रामाणिक है।",
        "**हम क्या जानकारी लेते हैं:** आपका नाम, ईमेल, मोबाइल नंबर, एजेंसी का विवरण, साइन-इन का इतिहास (समय, IP पता, ब्राउज़र), भुगतान से जुड़े संदर्भ और वे संदेश जो आप हमें भेजते हैं।",
        "**क्यों:** आपका खाता चलाने, उसे सुरक्षित रखने, भुगतान लेने और आपके सवालों का जवाब देने के लिए। हम विज्ञापन नहीं दिखाते और आपकी जानकारी नहीं बेचते।",
        "**कहाँ:** होस्ट की गई सेवा का डेटा सिंगापुर के सर्वर पर रखा जाता है। कुछ सेवा प्रदाता अन्य देशों में हैं।",
        `**आपके अधिकार:** आप अपनी जानकारी देख सकते हैं, उसे सुधरवा या हटवा सकते हैं, सहमति वापस ले सकते हैं, किसी को नामित कर सकते हैं और शिकायत कर सकते हैं। इसके लिए ${mail(COMPANY.grievanceEmail)} पर लिखें। समाधान से संतुष्ट न होने पर, यह प्रक्रिया उपलब्ध होने पर आप भारत के डेटा संरक्षण बोर्ड से शिकायत कर सकते हैं।`,
        "यदि आप किसी रियल एस्टेट एजेंसी के ग्राहक हैं, तो आपके डेटा की ज़िम्मेदारी उस एजेंसी की है। कृपया पहले उसी से संपर्क करें।",
      ],
    },
    {
      id: "tamil",
      title: "சுருக்க அறிவிப்பு (தமிழ்)",
      lang: "ta",
      clauses: [
        "இந்தச் சுருக்கம் தகவலுக்காக மட்டுமே. ஆங்கிலப் பதிப்பே அதிகாரப்பூர்வமானது.",
        "**நாங்கள் சேகரிப்பவை:** உங்கள் பெயர், மின்னஞ்சல், கைபேசி எண், நிறுவன விவரங்கள், உள்நுழைவு வரலாறு (நேரம், IP முகவரி, உலாவி), கட்டணம் தொடர்பான குறிப்பு எண்கள் மற்றும் நீங்கள் எங்களுக்கு அனுப்பும் செய்திகள்.",
        "**ஏன்:** உங்கள் கணக்கை இயக்கவும், பாதுகாக்கவும், கட்டணம் பெறவும், உங்கள் கேள்விகளுக்குப் பதிலளிக்கவும். நாங்கள் விளம்பரம் காட்டுவதில்லை; உங்கள் தகவலை விற்பதும் இல்லை.",
        "**எங்கே:** நாங்கள் வழங்கும் இணையச் சேவையின் தரவு சிங்கப்பூரில் உள்ள சேவையகங்களில் சேமிக்கப்படுகிறது. சில சேவை வழங்குநர்கள் வேறு நாடுகளில் உள்ளனர்.",
        `**உங்கள் உரிமைகள்:** உங்கள் தகவலைப் பார்க்கவும், திருத்தவும், நீக்கவும், சம்மதத்தைத் திரும்பப் பெறவும், ஒருவரை நியமிக்கவும், புகார் அளிக்கவும் உங்களுக்கு உரிமை உண்டு. ${mail(COMPANY.grievanceEmail)} முகவரிக்கு எழுதுங்கள். தீர்வு திருப்தியளிக்காவிட்டால், அந்த நடைமுறை அமலுக்கு வந்ததும் இந்தியத் தரவுப் பாதுகாப்பு வாரியத்திடம் புகார் அளிக்கலாம்.`,
        "நீங்கள் ஒரு ரியல் எஸ்டேட் நிறுவனத்தின் வாடிக்கையாளராக இருந்தால், உங்கள் தரவுக்கு அந்த நிறுவனமே பொறுப்பு. முதலில் அவர்களைத் தொடர்பு கொள்ளவும்.",
      ],
    },
  ],
};
