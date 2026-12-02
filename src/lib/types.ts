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
