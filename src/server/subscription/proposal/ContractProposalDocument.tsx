import type { ReactNode } from "react";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import type { SelectionLine } from "../pricing/describe-selection";
import type { ProposalSection } from "../products/types";
import { BRAND_COLORS, COMPANY } from "../receipt/company";
import { PdfHeader, PdfLine, pdfStyles } from "../receipt/pdf-layout";
import { toPdfText } from "../receipt/pdf-text";
import type { ContractProposal } from "./build-contract-proposal";

const styles = StyleSheet.create({
  page: { ...pdfStyles.page, paddingBottom: 60 },
  title: { ...pdfStyles.title, fontSize: 15 },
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

function Lines({ lines }: { lines: readonly SelectionLine[] }) {
  // Two beneficiaries can have the same name.
  return lines.map((line, index) => <PdfLine key={index} {...line} />);
}

const SECTIONS: Record<
  ProposalSection,
  {
    title: string | ((proposal: ContractProposal) => string);
    render: (proposal: ContractProposal) => ReactNode;
  }
> = {
  SUBSCRIBER: {
    title: "Souscripteur",
    render: (proposal) => <Lines lines={proposal.subscriber} />,
  },
  INSURED: {
    title: "Assurés couverts",
    render: (proposal) => (
      <Table
        columns={[
          { title: "Qualité", flex: 2 },
          { title: "Nom et prénoms", flex: 4 },
          { title: "Date et lieu de naissance", flex: 3 },
          { title: proposal.labels.cover, flex: 2, align: "right" },
        ]}
        rows={proposal.insured.map((person) => [
          person.roleLabel,
          person.fullName,
          person.birth,
          person.capital,
        ])}
      />
    ),
  },
  BENEFICIARIES: {
    title: (proposal) => proposal.labels.beneficiaries,
    render: (proposal) => <Lines lines={proposal.beneficiaries} />,
  },
  PURPOSE: {
    title: "Objet de la garantie",
    render: (proposal) => <Text>{toPdfText(proposal.purpose)}</Text>,
  },
  CONTRACT_LIFE: {
    title: "Vie du contrat",
    render: (proposal) => <Lines lines={proposal.contractLife} />,
  },
  GUARANTEES: {
    title: "Garanties et prime",
    render: (proposal) => (
      <>
        <Table
          columns={[
            { title: "Garantie", flex: 4 },
            { title: proposal.labels.cover, flex: 3, align: "right" },
            { title: proposal.labels.premium, flex: 2, align: "right" },
          ]}
          rows={proposal.guarantees.map((guarantee) => [
            guarantee.label,
            guarantee.capital,
            guarantee.premium,
          ])}
        />
        <View style={{ ...pdfStyles.total, marginTop: 8 }} wrap={false}>
          <Text>{proposal.labels.total}</Text>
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

function sectionTitle(id: ProposalSection, proposal: ContractProposal): string {
  const { title } = SECTIONS[id];
  return typeof title === "string" ? title : title(proposal);
}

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
        <Text style={styles.title}>{toPdfText(proposal.title)}</Text>
        <Text style={styles.reservation}>{toPdfText(proposal.reservation)}</Text>
        <View style={pdfStyles.section}>
          <PdfLine label="Référence de la demande" value={proposal.reference} />
          <PdfLine label="Date d'édition" value={proposal.editedOn} />
        </View>

        {proposal.sections.map((id) => (
          // Only the legal notices can be long enough to need two pages.
          <View key={id} style={pdfStyles.section} wrap={id === "LEGAL"}>
            <Text style={pdfStyles.sectionTitle} minPresenceAhead={60}>
              {sectionTitle(id, proposal)}
            </Text>
            {SECTIONS[id].render(proposal)}
          </View>
        ))}

        <View style={styles.footer} fixed>
          <Text>{toPdfText(`${proposal.reservation}  |  ${proposal.version}`)}</Text>
          <Text
            render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`}
          />
        </View>
      </Page>
    </Document>
  );
}
