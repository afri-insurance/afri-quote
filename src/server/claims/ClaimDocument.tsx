import { Document, Page, Text, View } from "@react-pdf/renderer";

import { AFRI_INSURANCE } from "@/server/subscription/receipt/company";
import { PdfHeader, PdfLine, pdfStyles as styles } from "@/server/subscription/receipt/pdf-layout";
import { toPdfText } from "@/server/subscription/receipt/pdf-text";

import { CLAIM_TITLE, type ClaimContent } from "./claim-content";
import { OMITTED_FILES_WARNING } from "./claim-email";

/** Only a description can be longer than a page: the rest is never cut. */
const isLong = (value: string) => value.length > 500;

/** Claim declaration for the claims team. The photos stay beside it, in the email. */
export function ClaimDocument({ claim, logo }: { claim: ClaimContent; logo: Buffer }) {
  const sections = [...claim.sections, { title: "Pièces jointes", rows: claim.files }];
  return (
    <Document title={CLAIM_TITLE} author={AFRI_INSURANCE.legalName} language="fr">
      <Page size="A4" style={styles.page}>
        <PdfHeader logo={logo} company={AFRI_INSURANCE} />
        <Text style={styles.title}>{CLAIM_TITLE}</Text>
        <View style={styles.section}>
          <PdfLine label="Déclaration reçue le" value={claim.receivedOn} />
        </View>

        {sections.map(({ title, rows }) => (
          <View key={title} style={styles.section} wrap={rows.some(([, value]) => isLong(value))}>
            <Text style={styles.sectionTitle}>{title}</Text>
            {rows.map(([label, value]) => (
              <PdfLine key={label} label={label} value={value} wrap={isLong(value)} />
            ))}
          </View>
        ))}

        {claim.omittedFiles.length > 0 && (
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>{OMITTED_FILES_WARNING}</Text>
            {claim.omittedFiles.map((name, index) => (
              <Text key={index}>{toPdfText(`- ${name}`)}</Text>
            ))}
          </View>
        )}
      </Page>
    </Document>
  );
}
