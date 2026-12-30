import { Image, StyleSheet, Text, View } from "@react-pdf/renderer";

import { BRAND_COLORS, COMPANY } from "./company";
import { toPdfText } from "./pdf-text";

/** Look shared by the receipt and the contract proposal. */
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

/** Logo and details of the company, at the top of the first page. */
export function PdfHeader({ logo }: { logo: Buffer }) {
  return (
    <View style={pdfStyles.header}>
      {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF image: no "alt" property */}
      <Image src={logo} style={pdfStyles.logo} />
      <View style={pdfStyles.company}>
        <Text style={pdfStyles.companyName}>{COMPANY.legalName}</Text>
        <Text>{COMPANY.address}</Text>
        <Text>{`Tél. : ${COMPANY.phone}  -  ${COMPANY.email}`}</Text>
        <Text>{`${COMPANY.registration}  -  ${COMPANY.approval}`}</Text>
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
