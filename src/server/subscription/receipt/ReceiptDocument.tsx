import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import { CONTRACT_NOTICE } from "@/lib/subscription/contract-notice";

import type { Receipt } from "./build-receipt";
import { BRAND_COLORS, COMPANY } from "./company";
import { toPdfText } from "./pdf-text";

const styles = StyleSheet.create({
  page: { padding: 40, fontFamily: "Helvetica", fontSize: 10, color: "#1f2937" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingBottom: 16,
    borderBottomWidth: 2,
    borderBottomColor: BRAND_COLORS.primary,
  },
  logo: { width: 62, height: 70 },
  company: { flex: 1, gap: 3, fontSize: 9, color: "#4b5563" },
  companyName: { fontFamily: "Helvetica-Bold", fontSize: 12, color: BRAND_COLORS.secondary },
  title: {
    marginTop: 22,
    fontFamily: "Helvetica-Bold",
    fontSize: 18,
    color: BRAND_COLORS.secondary,
  },
  section: { marginTop: 18 },
  sectionTitle: {
    marginBottom: 6,
    fontFamily: "Helvetica-Bold",
    fontSize: 11,
    color: BRAND_COLORS.primary,
  },
  line: {
    flexDirection: "row",
    paddingVertical: 5,
    borderBottomWidth: 0.5,
    borderBottomColor: "#e5e7eb",
  },
  label: { width: 170, color: "#6b7280" },
  value: { flex: 1, fontFamily: "Helvetica-Bold" },
  total: {
    marginTop: 18,
    padding: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    fontFamily: "Helvetica-Bold",
    fontSize: 13,
    color: "#ffffff",
    backgroundColor: BRAND_COLORS.secondary,
  },
  notice: {
    marginTop: 18,
    padding: 12,
    gap: 4,
    borderLeftWidth: 3,
    borderLeftColor: BRAND_COLORS.primary,
    backgroundColor: "#fdf1ec",
  },
  noticeTitle: { fontFamily: "Helvetica-Bold" },
});

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line} wrap={false}>
      <Text style={styles.label}>{toPdfText(label)}</Text>
      <Text style={styles.value}>{toPdfText(value)}</Text>
    </View>
  );
}

/** Payment receipt of a subscription. It is not the insurance contract. */
export function ReceiptDocument({ receipt, logo }: { receipt: Receipt; logo: Buffer }) {
  return (
    <Document title="Reçu de souscription" author={COMPANY.legalName} language="fr">
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF image: no "alt" property */}
          <Image src={logo} style={styles.logo} />
          <View style={styles.company}>
            <Text style={styles.companyName}>{COMPANY.legalName}</Text>
            <Text>{COMPANY.address}</Text>
            <Text>{`Tél. : ${COMPANY.phone}  -  ${COMPANY.email}`}</Text>
            <Text>{`${COMPANY.registration}  -  ${COMPANY.approval}`}</Text>
          </View>
        </View>

        <Text style={styles.title}>Reçu de souscription</Text>

        <View style={styles.section}>
          <Line label="Référence" value={receipt.reference} />
          <Line label="Date du paiement" value={receipt.date} />
          <Line
            label="Souscripteur"
            value={`${receipt.policyholder.firstName} ${receipt.policyholder.lastName}`}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Produit</Text>
          <Line label="Produit" value={receipt.productName} />
          {receipt.selection.map((line) => (
            <Line key={line.label} label={line.label} value={line.value} />
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Personnes assurées</Text>
          {receipt.persons.map((person, index) => (
            <Line key={index} label={person.roleLabel} value={person.fullName} />
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Paiement</Text>
          <Line label="Moyen de paiement" value={receipt.paymentMethod} />
          <Line label="Référence Smobilpay" value={receipt.ptn} />
        </View>

        <View style={styles.total} wrap={false}>
          <Text>Prime payée</Text>
          <Text>{toPdfText(receipt.amount)}</Text>
        </View>

        <View style={styles.notice} wrap={false}>
          <Text style={styles.noticeTitle}>
            Ce document est un reçu de paiement. Ce n&apos;est pas le contrat d&apos;assurance.
          </Text>
          <Text>{CONTRACT_NOTICE}</Text>
        </View>
      </Page>
    </Document>
  );
}
