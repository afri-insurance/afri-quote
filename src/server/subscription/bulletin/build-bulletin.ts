import { DEFAULT_BENEFICIARIES, SCHOOL_LABEL } from "@/lib/subscription/beneficiary-form-text";
import { formatBirthDate } from "@/lib/subscription/subscription-display";
import type { Row } from "@/server/email/email-layout";

import type { PaidSubscription, Receipt } from "../receipt/build-receipt";

const NOT_GIVEN = "non renseigné";

/** What the staff needs to issue the contract in the internal software. */
export interface Bulletin {
  sections: { title: string; rows: Row[] }[];
  /** What the staff has to do, in order. */
  steps: string[];
}

type Section = Bulletin["sections"][number];

function beneficiariesSection(beneficiaries: PaidSubscription["beneficiaries"]): Section {
  return {
    title: "Bénéficiaires en cas de décès",
    rows:
      beneficiaries.length === 0
        ? [["Aucun bénéficiaire désigné", DEFAULT_BENEFICIARIES]]
        : beneficiaries.map((beneficiary, index): Row => [
            `Bénéficiaire ${index + 1}`,
            [
              beneficiary.fullName,
              `Lien : ${beneficiary.relationship}`,
              `Part : ${beneficiary.sharePercent} %`,
            ].join("\n"),
          ]),
  };
}

/** Pure function. */
export function buildBulletin(subscription: PaidSubscription, receipt: Receipt): Bulletin {
  const { policyholder } = receipt;
  const { beneficiaries, customerEmail } = subscription;
  return {
    sections: [
      {
        title: "Souscription",
        rows: [
          ["Référence", receipt.reference],
          ["Produit", receipt.productName],
          ...[...receipt.selection, ...receipt.contractLines].map(
            ({ label, value }): Row => [label, value],
          ),
        ],
      },
      {
        title: "Souscripteur",
        rows: [
          ["Prénom", policyholder.firstName],
          ["Nom", policyholder.lastName],
          ["Date de naissance", formatBirthDate(policyholder.birthDate)],
          ["Lieu de naissance", policyholder.birthPlace ?? NOT_GIVEN],
          ["Téléphone", policyholder.phone ?? NOT_GIVEN],
          ["E-mail", customerEmail ?? NOT_GIVEN],
          ["Numéro de CNI ou de passeport", policyholder.idDocumentNumber ?? NOT_GIVEN],
          ["NIU", policyholder.taxId ?? NOT_GIVEN],
          ["Adresse", policyholder.address ?? NOT_GIVEN],
          ["Profession", policyholder.occupation ?? NOT_GIVEN],
        ],
      },
      {
        title: receipt.personsTitle,
        rows: [
          ...receipt.persons.map((person): Row => [
            person.roleLabel,
            [
              person.fullName,
              `Date de naissance : ${formatBirthDate(person.birthDate)}`,
              `Lieu de naissance : ${person.birthPlace ?? NOT_GIVEN}`,
            ].join("\n"),
          ]),
          ...(receipt.hasNamedBeneficiaries
            ? []
            : [[SCHOOL_LABEL, receipt.school ?? NOT_GIVEN] satisfies Row]),
        ],
      },
      ...(receipt.hasNamedBeneficiaries ? [beneficiariesSection(beneficiaries)] : []),
      {
        title: "Paiement",
        rows: [
          ["Prime payée", receipt.amount],
          ["Moyen de paiement", receipt.paymentMethod],
          ["Référence Smobilpay", receipt.ptn],
          ["Date du paiement", receipt.date],
          ["Téléphone qui a payé", subscription.paymentPhone],
        ],
      },
    ],
    steps: [
      "Établissez le contrat dans le logiciel interne.",
      `Envoyez-le au client par e-mail${customerEmail ? `, à l'adresse ${customerEmail}` : ""}, avec les conditions générales.`,
    ],
  };
}
