import type { ReactNode } from "react";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import type { ProposalSection } from "../products/types";
import { BRAND_COLORS, COMPANY } from "../receipt/company";
import { PdfHeader, PdfLine, pdfStyles } from "../receipt/pdf-layout";
import { toPdfText } from "../receipt/pdf-text";
import type { ContractProposal } from "./build-contract-proposal";

const RESERVATION = "Proposition - sous réserve. Ce document n'est pas le contrat définitif.";

const styles = StyleSheet.create({
  page: { ...pdfStyles.page, paddingBottom: 60 },
  subtitle: { marginTop: 4, fontSize: 12, color: "#4b5563" },
  reservation: {
    marginTop: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: BRAND_COLORS.primary,
    fontFamily: "Helvetica-Bold",
    color: BRAND_COLORS.primary,
  },
  paragraph: { marginBottom: 6 },
  tableHeader: {
    flexDirection: "row",
    padding: 5,
    gap: 8,
    fontFamily: "Helvetica-Bold",
    fontSize: 9,
    color: "#ffffff",
    backgroundColor: BRAND_COLORS.secondary,
  },
  tableRow: {
    flexDirection: "row",
    padding: 5,
    gap: 8,
    fontSize: 9,
    borderBottomWidth: 0.5,
    borderBottomColor: "#e5e7eb",
  },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 40,
    right: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: "#6b7280",
  },
});

interface Column {
  title: string;
  /** Share of the width. */
  flex: number;
  align?: "right";
}

function Table({ columns, rows }: { columns: Column[]; rows: string[][] }) {
  const cell = (column: Column) => ({ flex: column.flex, textAlign: column.align });
  return (
    <View>
      <View style={styles.tableHeader} wrap={false}>
        {columns.map((column) => (
          <Text key={column.title} style={cell(column)}>
            {column.title}
          </Text>
        ))}
      </View>
      {rows.map((row, index) => (
        <View key={index} style={styles.tableRow} wrap={false}>
          {row.map((value, position) => (
            <Text key={position} style={cell(columns[position])}>
              {value.split("\n").map(toPdfText).join("\n")}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

const SECTIONS: Record<
  ProposalSection,
  { title: string; render: (proposal: ContractProposal) => ReactNode }
> = {
  GENERAL: {
    title: "Informations générales",
    render: (proposal) =>
      proposal.general.map((line) => <PdfLine key={line.label} {...line} />),
  },
  INSURED: {
    title: "Assuré(s)",
    render: (proposal) => (
      <Table
        columns={[
          { title: "Qualité", flex: 2 },
          { title: "Nom et prénom", flex: 3 },
          { title: "Informations", flex: 4 },
        ]}
        rows={proposal.insured.map((person) => [
          person.roleLabel,
          person.fullName,
          person.details,
        ])}
      />
    ),
  },
  PRODUCT: {
    title: "Caractéristiques du produit",
    render: (proposal) => (
      <>
        <Text style={styles.paragraph}>{toPdfText(proposal.description)}</Text>
        <PdfLine label="Produit" value={proposal.productName} />
        {proposal.characteristics.map((line) => (
          <PdfLine key={line.label} {...line} />
        ))}
      </>
    ),
  },
  GUARANTEES: {
    title: "Tableau des garanties",
    render: (proposal) => (
      <Table
        columns={[
          { title: "Garantie", flex: 4 },
          { title: "Capital", flex: 3, align: "right" },
          { title: "Franchise", flex: 2, align: "right" },
          { title: "Prime annuelle", flex: 2, align: "right" },
        ]}
        rows={proposal.guarantees.map((guarantee) => [
          guarantee.label,
          guarantee.capital,
          guarantee.deductible,
          guarantee.premium,
        ])}
      />
    ),
  },
  PREMIUM: {
    title: "Décompte de prime",
    render: (proposal) => (
      <>
        {proposal.premiumLines.map((line) => (
          <PdfLine key={line.label} {...line} />
        ))}
        <View style={{ ...pdfStyles.total, marginTop: 8 }} wrap={false}>
          <Text>Prime annuelle TTC à payer</Text>
          <Text>{toPdfText(proposal.total)}</Text>
        </View>
      </>
    ),
  },
  LEGAL: {
    title: "Mentions légales",
    render: (proposal) => (
      <>
        {proposal.legalNotices.map((notice) => (
          <Text key={notice} style={styles.paragraph}>
            {toPdfText(notice)}
          </Text>
        ))}
        <Text style={styles.paragraph}>
          {`Conditions générales applicables : ${proposal.generalTermsVersion}`}
        </Text>
      </>
    ),
  },
};

/** What the customer reads before signing. The product chooses the sections. */
export function ContractProposalDocument({
  proposal,
  logo,
}: {
  proposal: ContractProposal;
  logo: Buffer;
}) {
  return (
    <Document title={proposal.title} author={COMPANY.legalName} language="fr">
      <Page size="A4" style={styles.page}>
        <PdfHeader logo={logo} />
        <Text style={pdfStyles.title}>{toPdfText(proposal.title)}</Text>
        <Text style={styles.subtitle}>{toPdfText(proposal.productName)}</Text>
        <Text style={styles.reservation}>{RESERVATION}</Text>

        {proposal.sections.map((id) => (
          // Only the legal notices can be long enough to need two pages.
          <View key={id} style={pdfStyles.section} wrap={id === "LEGAL"}>
            <Text style={pdfStyles.sectionTitle} minPresenceAhead={60}>
              {SECTIONS[id].title}
            </Text>
            {SECTIONS[id].render(proposal)}
          </View>
        ))}

        <View style={styles.footer} fixed>
          <Text>{`Proposition - sous réserve  |  ${proposal.version}`}</Text>
          <Text
            render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`}
          />
        </View>
      </Page>
    </Document>
  );
}
