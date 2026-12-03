export type AppRole = 'owner' | 'student' | 'parent';
export type JoinStatus = 'pending' | 'approved' | 'rejected';

export type Profile = {
  id: string;
  full_name: string;
  phone: string | null;
  primary_role: AppRole;
};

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
};

export type Batch = {
  id: string;
  academy_id?: string;
  name: string;
  days: number[];
  start_time: string;
  end_time: string;
  monthly_fee: number;
};

export type Guardian = {
  id: string;
  full_name: string | null;
  phone: string;
  user_id: string | null;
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
};

export type AttendanceStatus = 'present' | 'late' | 'absent' | 'leave';

export type Attendance = {
  id: string;
  student_id: string;
  batch_id: string;
  class_date: string;
  status: AttendanceStatus;
  checked_in_at: string | null;
  distance_m: number | null;
  source: 'app' | 'owner' | 'auto';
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
  data: { type?: string; student_id?: string; academy_id?: string; batch_id?: string; date?: string };
  read_at: string | null;
  created_at: string;
};
