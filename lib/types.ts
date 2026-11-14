/**
 * Domain types shared by the UI, API routes and both data drivers.
 * Column names mirror the SQL schema in supabase/migrations exactly.
 */

export type Role = 'doctor' | 'pharmacist' | 'admin';
export type Sex = 'male' | 'female' | 'other';
export type PrescriptionStatus = 'active' | 'dispensed' | 'expired';
export type InputMode = 'voice' | 'photo' | 'manual';
export type SmsType = 'rx' | 'receipt';
export type StockReason = 'opening' | 'receive' | 'dispense' | 'adjust';

export interface Facility {
  id: string;
  name: string;
  district: string;
  type: string;
}

export interface User {
  id: string;
  name: string;
  phone: string;
  role: Role;
  facility_id: string | null;
  bmdc_reg_no: string | null;
}

export interface Patient {
  id: string;
  health_id: string;
  name: string;
  age: number | null;
  sex: Sex | null;
  phone: string;
  created_at: string;
}

export interface Medicine {
  id: string;
  generic_name: string;
  brand_name: string | null;
  strength: string | null;
  form: string | null;
  is_antibiotic: boolean;
}

export interface Prescription {
  id: string;
  code: string;
  patient_id: string;
  doctor_id: string;
  facility_id: string;
  status: PrescriptionStatus;
  input_mode: InputMode;
  created_at: string;
  expires_at: string;
  dispensed_at: string | null;
}

export interface PrescriptionItem {
  id: string;
  prescription_id: string;
  medicine_id: string;
  dose: number;
  frequency_per_day: number;
  duration_days: number;
  quantity: number;
  instructions: string | null;
}

export interface Dispense {
  id: string;
  prescription_id: string;
  pharmacist_id: string;
  facility_id: string;
  medicine_id: string;
  quantity_given: number;
  given_at: string;
}

export interface Stock {
  facility_id: string;
  medicine_id: string;
  quantity: number;
  updated_at: string;
}

/** Ledger of every stock change. Used to detect "dispensed ≠ stock decrease" mismatches. */
export interface StockMovement {
  id: string;
  facility_id: string;
  medicine_id: string;
  delta: number;
  reason: StockReason;
  ref_id: string | null;
  created_by: string | null;
  created_at: string;
}

export interface SmsLog {
  id: string;
  patient_phone: string;
  type: SmsType;
  body: string;
  sent_at: string;
  reply: string | null;
  replied_at: string | null;
  flagged: boolean;
  related_dispense_id: string | null;
  related_prescription_id: string | null;
}

/** Not in the original brief's table list; added so a "0" reply becomes a trackable complaint. */
export interface Complaint {
  id: string;
  prescription_id: string | null;
  dispense_id: string | null;
  sms_id: string | null;
  patient_phone: string;
  reason: string;
  status: 'open' | 'resolved';
  created_at: string;
}

/** The whole dataset, as produced by the seed generator and held by the local driver. */
export interface Dataset {
  facilities: Facility[];
  users: User[];
  patients: Patient[];
  medicines: Medicine[];
  prescriptions: Prescription[];
  prescription_items: PrescriptionItem[];
  dispenses: Dispense[];
  stock: Stock[];
  stock_movements: StockMovement[];
  sms_log: SmsLog[];
  complaints: Complaint[];
}

export const ROLE_LABEL_BN: Record<Role, string> = {
  doctor: 'ডাক্তার',
  pharmacist: 'ফার্মাসিস্ট',
  admin: 'অ্যাডমিন',
};

/** Home route for each role after login. */
export const ROLE_HOME: Record<Role, string> = {
  doctor: '/doctor',
  pharmacist: '/pharmacy',
  admin: '/admin',
};
