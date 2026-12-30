export interface ClaimsDeclarationFormData {
  contactPhone: string;
  /** Optional. */
  contactEmail: string;
  insuredName: string;
  incidentDate: string;
  incidentPlace: string;
  vehiclePlate: string;
  policyNumber: string;
  coverageStart: string;
  coverageEnd: string;
  adverseName: string;
  adversePlate: string;
  /** One of ADVERSE_INSURERS. Optional. */
  adverseInsurer: string;
  circumstances: string;
  damageInsuredVehicle: string;
  damageAdverseVehicle: string;
  injuredCount: string;
  deceasedCount: string;
  insuranceCertificateNumber: string;
  photos: File[];
  /** Optional. */
  amicableReport: File | null;
  /** Optional. */
  vehicleRegistration: File | null;
}

export const EMPTY_CLAIMS_FORM: ClaimsDeclarationFormData = {
  contactPhone: "",
  contactEmail: "",
  insuredName: "",
  incidentDate: "",
  incidentPlace: "",
  vehiclePlate: "",
  policyNumber: "",
  coverageStart: "",
  coverageEnd: "",
  adverseName: "",
  adversePlate: "",
  adverseInsurer: "",
  circumstances: "",
  damageInsuredVehicle: "",
  damageAdverseVehicle: "",
  injuredCount: "0",
  deceasedCount: "0",
  insuranceCertificateNumber: "",
  photos: [],
  amicableReport: null,
  vehicleRegistration: null,
};
