import { Document, Page, Text, View } from "@react-pdf/renderer";

import { COMPANY } from "../receipt/company";
import { PdfHeader, PdfSection, pdfStyles as styles } from "../receipt/pdf-layout";
import { toPdfText } from "../receipt/pdf-text";
import type { Bulletin } from "./build-bulletin";

const TITLE = "Bulletin de souscription";

/** Details of a paid subscription, for the staff who issue the contract. */
export function BulletinDocument({ bulletin, logo }: { bulletin: Bulletin; logo: Buffer }) {
  return (
    <Document title={TITLE} author={COMPANY.legalName} language="fr">
      <Page size="A4" style={styles.page}>
        <PdfHeader logo={logo} />
        <Text style={styles.title}>{TITLE}</Text>

        {bulletin.sections.map(({ title, rows }) => (
          <PdfSection key={title} title={title} rows={rows} />
        ))}

        <View style={styles.notice} wrap={false}>
          <Text style={styles.noticeTitle}>À faire (contrat promis au client sous 48 heures)</Text>
          {bulletin.steps.map((step, index) => (
            <Text key={index}>{toPdfText(`${index + 1}. ${step}`)}</Text>
          ))}
        </View>
      </Page>
    </Document>
  );
}
