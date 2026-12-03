export type AppRole = "owner" | "student" | "parent";
export type JoinStatus = "pending" | "approved" | "rejected";

export type Profile = {
  id: string;
  full_name: string;
  phone: string | null;
  primary_role: AppRole;
  language: "en" | "te" | "hi";
  notify_fees: boolean;
  notify_class: boolean;
};

export type AcademyKind =
  | "dance"
  | "fitness"
  | "yoga"
  | "martial_arts"
  | "swimming"
  | "tuition"
  | "music"
  | "other";

export type Academy = {
  id: string;
  owner_id: string;
  name: string;
  address: string | null;
  code: string;
  latitude: number | null;
  longitude: number | null;
  checkin_radius_m: number;
  checkin_open_before_min: number;
  late_after_min: number;
  checkin_close_after_min: number;
  brand_color: string | null;
  logo_path: string | null;
  kind: AcademyKind;
  upi_id: string | null;
  payee_name: string | null;
  contact_phone: string | null;
  default_due_day: number;
  qr_allow_checkout: boolean;
  qr_only_in_window: boolean;
  remind_before: boolean;
  remind_on_due: boolean;
  remind_after: boolean;
  remind_weekly: boolean;
  remind_parents: boolean;
  gateway_status:
    | "not_started"
    | "account_created"
    | "kyc_submitted"
    | "under_review"
    | "live";
};

export type Batch = {
  id: string;
  academy_id?: string;
  name: string;
  days: number[];
  start_time: string;
  end_time: string;
  monthly_fee: number;
  trainer_name: string | null;
};

export type Guardian = {
  id: string;
  full_name: string | null;
  phone: string;
  user_id: string | null;
  accepted_at?: string | null;
  alert_absent?: boolean;
  alert_checkout?: boolean;
};

export type Student = {
  id: string;
  academy_id: string;
  batch_id: string | null;
  user_id: string | null;
  full_name: string;
  status: JoinStatus;
  requested_by: string;
  created_at: string;
  decided_at: string | null;
  phone: string | null;
  level: string | null;
  date_of_birth: string | null;
  fee_plan_id: string | null;
};

export type AttendanceStatus = "present" | "late" | "absent" | "leave";

export type Attendance = {
  id: string;
  student_id: string;
  batch_id: string;
  class_date: string;
  status: AttendanceStatus;
  checked_in_at: string | null;
  checked_out_at: string | null;
  source: "app" | "owner" | "auto" | "qr" | "staff";
};

export type Leave = {
  id: string;
  student_id: string;
  leave_date: string;
  reason: string | null;
};

export type ClassSession = {
  batch_id: string;
  class_date: string;
  cancelled: boolean;
  cancel_reason: string | null;
  closed_at: string | null;
};

export type AppNotification = {
  id: string;
  title: string;
  body: string;
  data: {
    type?: string;
    student_id?: string;
    academy_id?: string;
    batch_id?: string;
    date?: string;
    payment_id?: string;
    due_id?: string;
    bit_id?: string;
  };
  read_at: string | null;
  created_at: string;
};

export type FeePlanKind = "monthly" | "quarterly" | "class_pack" | "one_time";

export type FeePlan = {
  id: string;
  academy_id: string;
  name: string;
  kind: FeePlanKind;
  amount: number;
  due_day: number;
  late_fee: number;
  late_after_days: number;
  classes: number | null;
  valid_days: number | null;
  installments: number;
  active: boolean;
};

export type Due = {
  id: string;
  academy_id: string;
  student_id: string;
  fee_plan_id: string | null;
  key: string;
  title: string;
  amount: number;
  due_date: string;
  late_fee: number;
  late_after_days: number;
  waived: boolean;
};

export type PaymentMethod = "cash" | "upi" | "card" | "online" | "other";

export type Payment = {
  id: string;
  academy_id: string;
  student_id: string;
  due_id: string | null;
  amount: number;
  method: PaymentMethod;
  paid_on: string;
  note: string | null;
  ref: string | null;
  status: "confirmed" | "pending" | "rejected";
  receipt_no: string | null;
  created_at: string;
};

export type Staff = {
  id: string;
  academy_id: string;
  user_id: string | null;
  full_name: string;
  phone: string;
};

export type Lead = {
  id: string;
  academy_id: string;
  name: string;
  phone: string | null;
  source: "link" | "instagram" | "walk_in" | "referral" | "other";
  note: string | null;
  preferred: string | null;
  status: "new" | "call_back" | "trial_booked" | "joined" | "lost";
  created_at: string;
};

export type Announcement = {
  id: string;
  academy_id: string;
  batch_id: string | null;
  title: string;
  body: string;
  created_at: string;
};

export type StudentNote = {
  id: string;
  student_id: string;
  body: string;
  author_name: string | null;
  created_at: string;
};

export type Song = {
  id: string;
  academy_id: string;
  title: string;
  file_path: string;
  duration_s: number | null;
  bpm: number;
};

export type PracticeBit = {
  id: string;
  song_id: string;
  academy_id: string;
  batch_id: string | null;
  name: string;
  start_s: number;
  end_s: number;
  shared: boolean;
  created_at: string;
};
