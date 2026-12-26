import { COMPANY, PRODUCT } from "@/lib/company";
import { mail, type LegalDoc } from "./doc";

const KB = COMPANY.name;

export const licences: LegalDoc = {
  path: "/legal/licences",
  title: "Licences",
  description: `The licence for ${PRODUCT.name}, and the open-source software and fonts it uses.`,
  summary: [
    `${PRODUCT.name} is proprietary software of ${KB}. Seeing its code does not give you a licence to use it.`,
    "It uses open-source packages that keep their own licences. All of them are listed below.",
    "One optional image library uses components under the LGPL. You have extra rights for those.",
  ],
  sections: [
    {
      id: "product",
      title: `The licence for ${PRODUCT.name}`,
      clauses: [
        `${PRODUCT.name}, including its source code, design, text and documentation, belongs to ${COMPANY.legalName}, trading as ${KB}. All rights are reserved.`,
        "Customers may use it under the [Terms of Service](/legal/terms). To run it yourself, embed it or present it under your own brand, you need a written agreement with us.",
        "If the source code can be viewed in a public repository, that is for information. It does not give permission to copy, run, change or distribute it, apart from the rights that the terms of the repository host necessarily give to its users.",
        `For a licence, write to ${mail(COMPANY.email)}.`,
      ],
    },
    {
      id: "trademarks",
      title: "Names and trademarks",
      clauses: [
        `${KB}, ${PRODUCT.name} and their logos identify our business and products. Do not use them in a way that suggests we made or approved something that we did not.`,
        "Other names belong to their owners. We use Twilio, WhatsApp, Meta, Anthropic, Claude, Google, Microsoft, Stripe, Render and others only to say what the product works with. This does not mean that they endorse it.",
      ],
    },
    {
      id: "fonts",
      title: "Fonts",
      clauses: [
        {
          text: "These fonts are used unmodified under the [SIL Open Font License 1.1](https://openfontlicense.org). They are served from our own server.",
          table: {
            head: ["Font", "Copyright"],
            rows: [
              ["Inter", "Copyright 2016 The Inter Project Authors (github.com/rsms/inter)"],
              ["Space Grotesk", "Copyright 2020 The Space Grotesk Project Authors (github.com/floriankarsten/space-grotesk)"],
              ["Noto Sans", "Copyright 2022 The Noto Project Authors (github.com/notofonts/latin-greek-cyrillic)"],
              ["Noto Sans Devanagari", "Copyright 2022 The Noto Project Authors (github.com/notofonts/devanagari)"],
              ["Noto Sans Tamil", "Copyright 2022 The Noto Project Authors (github.com/notofonts/tamil)"],
            ],
          },
        },
      ],
    },
    {
      id: "lgpl",
      title: "Components under the LGPL",
      clauses: [
        "The web framework installs an optional image library called sharp. It loads a set of image libraries, libvips and others, from packages whose names start with @img/sharp-libvips. They are licensed under the GNU Lesser General Public License, version 3 or later.",
        "We have not changed them. They are separate shared libraries, so you can replace them with your own build in a copy of the software that you run, and nothing in our terms prevents reverse engineering to debug such a change. Source code and build scripts are at [github.com/lovell/sharp-libvips](https://github.com/lovell/sharp-libvips).",
        `If you received a copy of the software from us and cannot get the source code there, write to ${mail(COMPANY.email)} and we will help you get it.`,
      ],
    },
    {
      id: "packages",
      title: "Open-source packages",
      clauses: [
        "The table below is generated from the exact package versions the product is built with. Packages marked \"one platform\" are compiled files for one operating system or processor, and only the matching one is installed.",
        "Data from caniuse.com, in the package caniuse-lite, is used unmodified under the [Creative Commons Attribution 4.0 licence](https://creativecommons.org/licenses/by/4.0/).",
        "The full copyright notices and licence texts are in the [third-party notices](/legal/licences/notices) file. A container image built from our repository also contains development tools, such as test and style tools, with their own licence files in their folders.",
        "Nothing in our terms limits the rights that these licences give you in the packages themselves.",
      ],
    },
  ],
};
