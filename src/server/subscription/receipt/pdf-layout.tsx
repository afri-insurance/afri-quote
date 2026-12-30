import { Image, StyleSheet, Text, View } from "@react-pdf/renderer";

import type { Row } from "@/server/email/email-layout";

import { BRAND_COLORS, COMPANY, type Company } from "./company";
import { toPdfText } from "./pdf-text";

/** Look shared by all our PDFs. */
export const pdfStyles = StyleSheet.create({
  page: { padding: 40, fontFamily: "Helvetica", fontSize: 10, color: "#1f2937" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingBottom: 16,
    borderBottomWidth: 2,
    borderBottomColor: BRAND_COLORS.primary,
  },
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

/** Logo and details of the company, at the top of the first page. */
export function PdfHeader({ logo, company = COMPANY }: { logo: Buffer; company?: Company }) {
  return (
    <View style={pdfStyles.header}>
      {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF image: no "alt" property */}
      <Image src={logo} style={company.logo.pdf} />
      <View style={pdfStyles.company}>
        <Text style={pdfStyles.companyName}>{company.legalName}</Text>
        <Text>{company.address}</Text>
        <Text>{`Tél. : ${company.phone}  -  ${company.email}`}</Text>
        <Text>{`${company.registration}  -  ${company.approval}`}</Text>
      </View>
    </View>
  );
}

/** A long text needs `wrap`, to continue on the next page. */
export function PdfLine({
  label,
  value,
  wrap = false,
}: {
  label: string;
  value: string;
  wrap?: boolean;
}) {
  return (
    <View style={pdfStyles.line} wrap={wrap}>
      <Text style={pdfStyles.label}>{toPdfText(label)}</Text>
      <Text style={pdfStyles.value}>{value.split(/\r?\n/).map(toPdfText).join("\n")}</Text>
    </View>
  );
}

/** Only a description can be longer than a page: the rest is never cut. */
const isLong = (value: string) => value.length > 500;

/** A title and its lines, kept together on one page unless a value is long. */
export function PdfSection({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <View style={pdfStyles.section} wrap={rows.some(([, value]) => isLong(value))}>
      <Text style={pdfStyles.sectionTitle}>{title}</Text>
      {rows.map(([label, value], index) => (
        <PdfLine key={index} label={label} value={value} wrap={isLong(value)} />
      ))}
    </View>
  );
}
