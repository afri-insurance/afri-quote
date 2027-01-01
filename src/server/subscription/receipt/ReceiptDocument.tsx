import { Document, Page, Text, View } from "@react-pdf/renderer";

import { SCHOOL_LABEL } from "@/lib/subscription/beneficiary-form-text";
import { CONTRACT_NOTICE } from "@/lib/subscription/contract-notice";

import type { Receipt } from "./build-receipt";
import { COMPANY } from "./company";
import { PdfHeader, PdfLine, pdfStyles as styles } from "./pdf-layout";
import { toPdfText } from "./pdf-text";

/** Payment receipt of a subscription. It is not the insurance contract. */
export function ReceiptDocument({ receipt, logo }: { receipt: Receipt; logo: Buffer }) {
  return (
    <Document title="Reçu de souscription" author={COMPANY.legalName} language="fr">
      <Page size="A4" style={styles.page}>
        <PdfHeader logo={logo} />

        <Text style={styles.title}>Reçu de souscription</Text>

        <View style={styles.section}>
          <PdfLine label="Référence" value={receipt.reference} />
          <PdfLine label="Date du paiement" value={receipt.date} />
          <PdfLine
            label="Souscripteur"
            value={`${receipt.policyholder.firstName} ${receipt.policyholder.lastName}`}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Produit</Text>
          <PdfLine label="Produit" value={receipt.productName} />
          {receipt.selection.map((line) => (
            <PdfLine key={line.label} label={line.label} value={line.value} />
          ))}
          {receipt.contractLines.map((line) => (
            <PdfLine key={line.label} label={line.label} value={line.value} />
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{receipt.personsTitle}</Text>
          {receipt.persons.map((person, index) => (
            <PdfLine key={index} label={person.roleLabel} value={person.fullName} />
          ))}
          {receipt.school && <PdfLine label={SCHOOL_LABEL} value={receipt.school} />}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Paiement</Text>
          <PdfLine label="Moyen de paiement" value={receipt.paymentMethod} />
          <PdfLine label="Référence Smobilpay" value={receipt.ptn} />
        </View>

        <View style={styles.total} wrap={false}>
          <Text>Prime payée</Text>
          <Text>{toPdfText(receipt.amount)}</Text>
        </View>

        <View style={styles.notice} wrap={false}>
          <Text style={styles.noticeTitle}>
            Ce document est un reçu de paiement. Ce n&apos;est pas le contrat d&apos;assurance.
          </Text>
          {receipt.paymentNotice && <Text>{toPdfText(receipt.paymentNotice)}</Text>}
          <Text>{CONTRACT_NOTICE}</Text>
        </View>
      </Page>
    </Document>
  );
}
