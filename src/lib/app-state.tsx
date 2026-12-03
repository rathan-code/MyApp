import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

import { useAuth } from "./auth";
import { setBrand, toBrand } from "./brand";
import { supabase } from "./supabase";
import type { Academy, AppRole, Batch, JoinStatus } from "./types";

/**
 * Who the signed-in person is in each academy, and which "view" the app shows:
 * owner (and staff) view, student view or parent view. Each view has its own bottom tabs.
 */
export type Mode = AppRole;

export type TeamAcademy = Pick<
  Academy,
  | "id"
  | "name"
  | "code"
  | "brand_color"
  | "logo_path"
  | "kind"
  | "owner_id"
  | "upi_id"
> & {
  isOwner: boolean;
};

export type MemberAcademy = Pick<
  Academy,
  | "id"
  | "name"
  | "address"
  | "brand_color"
  | "logo_path"
  | "kind"
  | "upi_id"
  | "payee_name"
  | "contact_phone"
  | "checkin_open_before_min"
  | "late_after_min"
  | "checkin_close_after_min"
>;

export type Membership = {
  id: string;
  full_name: string;
  status: JoinStatus;
  user_id: string | null;
  batch_id: string | null;
  decided_at: string | null;
  date_of_birth: string | null;
  level: string | null;
  academy: MemberAcademy | null;
  batch: Batch | null;
};

export type ChildLink = {
  guardianId: string;
  accepted: boolean;
  alertAbsent: boolean;
  alertCheckout: boolean;
  student: Membership;
};

export const MEMBER_ACADEMY_FIELDS =
  "id, name, address, brand_color, logo_path, kind, upi_id, payee_name, contact_phone, checkin_open_before_min, late_after_min, checkin_close_after_min";
export const MEMBERSHIP_FIELDS = `id, full_name, status, user_id, batch_id, decided_at, date_of_birth, level, academy:academies(${MEMBER_ACADEMY_FIELDS}), batch:batches(*)`;

type AppState = {
  loading: boolean;
  mode: Mode;
  modes: Mode[];
  setMode: (m: Mode) => void;
  /** Academies I own or work at */
  team: TeamAcademy[];
  /** The academy the owner/staff view is showing */
  academy: TeamAcademy | null;
  setAcademyId: (id: string) => void;
  /** Me as a student */
  memberships: Membership[];
  /** My children (accepted links) */
  children: Membership[];
  childLinks: ChildLink[];
  /** Parent invites waiting for me to accept */
  invites: ChildLink[];
  /** Selected child (parent view) or my selected class (student view) */
  activeStudentId: string | null;
  setActiveStudentId: (id: string) => void;
  activeStudent: Membership | null;
  reload: () => Promise<void>;
};

const Ctx = createContext<AppState | null>(null);
const MODE_KEY = "studiopass.mode";
const ACADEMY_KEY = "studiopass.academy";
const STUDENT_KEY = "studiopass.student";

export function AppStateProvider({ children: kids }: PropsWithChildren) {
  const { session, profile } = useAuth();
  const uid = session?.user.id ?? null;
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const loading = !uid || loadedFor !== uid;
  const [team, setTeam] = useState<TeamAcademy[]>([]);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [childLinks, setChildLinks] = useState<ChildLink[]>([]);
  const [storedMode, setStoredMode] = useState<Mode | null>(null);
  const [academyId, setAcademyIdState] = useState<string | null>(null);
  const [studentId, setStudentIdState] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!uid) return;
    const [owned, staff, mine, links] = await Promise.all([
      supabase
        .from("academies")
        .select(
          "id, name, code, brand_color, logo_path, kind, owner_id, upi_id",
        )
        .eq("owner_id", uid)
        .order("created_at"),
      supabase
        .from("academy_staff")
        .select(
          "academy:academies(id, name, code, brand_color, logo_path, kind, owner_id, upi_id)",
        )
        .eq("user_id", uid),
      supabase
        .from("students")
        .select(MEMBERSHIP_FIELDS)
        .eq("user_id", uid)
        .neq("status", "rejected")
        .order("created_at")
        .returns<Membership[]>(),
      supabase
        .from("guardians")
        .select(
          `id, accepted_at, alert_absent, alert_checkout, student:students(${MEMBERSHIP_FIELDS})`,
        )
        .eq("user_id", uid)
        .returns<
          {
            id: string;
            accepted_at: string | null;
            alert_absent: boolean;
            alert_checkout: boolean;
            student: Membership | null;
          }[]
        >(),
    ]);
    const t: TeamAcademy[] = [
      ...(owned.data ?? []).map((a) => ({ ...a, isOwner: true })),
      ...(
        (staff.data ?? []) as unknown as {
          academy: Omit<TeamAcademy, "isOwner"> | null;
        }[]
      ).flatMap((s) => (s.academy ? [{ ...s.academy, isOwner: false }] : [])),
    ];
    setTeam([...new Map(t.map((a) => [a.id, a])).values()]);
    setMemberships(mine.data ?? []);
    setChildLinks(
      (links.data ?? [])
        .filter(
          (l) =>
            l.student &&
            l.student.status !== "rejected" &&
            l.student.user_id !== uid,
        )
        .map((l) => ({
          guardianId: l.id,
          accepted: !!l.accepted_at,
          alertAbsent: l.alert_absent,
          alertCheckout: l.alert_checkout,
          student: l.student!,
        })),
    );
  }, [uid]);

  useEffect(() => {
    if (!uid || !profile) return;
    let live = true;
    (async () => {
      const [m, a, s] = await Promise.all(
        [MODE_KEY, ACADEMY_KEY, STUDENT_KEY].map((k) =>
          AsyncStorage.getItem(k).catch(() => null),
        ),
      );
      if (!live) return;
      setStoredMode((m as Mode | null) ?? null);
      setAcademyIdState(a);
      setStudentIdState(s);
      await reload();
      if (live) setLoadedFor(uid);
    })();
    return () => {
      live = false;
    };
  }, [uid, profile, reload]);

  const children = useMemo(
    () => childLinks.filter((l) => l.accepted).map((l) => l.student),
    [childLinks],
  );
  const invites = useMemo(
    () => childLinks.filter((l) => !l.accepted),
    [childLinks],
  );

  const modes = useMemo(() => {
    const role = profile?.primary_role ?? "student";
    const list: Mode[] = [];
    if (role === "owner" || team.length) list.push("owner");
    if (role === "parent" || childLinks.length) list.push("parent");
    if (role === "student" || memberships.length) list.push("student");
    // the primary role first
    return list.sort((x, y) => (x === role ? -1 : y === role ? 1 : 0));
  }, [
    profile?.primary_role,
    team.length,
    childLinks.length,
    memberships.length,
  ]);

  const mode: Mode =
    storedMode && modes.includes(storedMode)
      ? storedMode
      : (modes[0] ?? "student");
  const academy = team.find((a) => a.id === academyId) ?? team[0] ?? null;
  const studentPool = mode === "parent" ? children : memberships;
  const activeStudent =
    studentPool.find((s) => s.id === studentId) ?? studentPool[0] ?? null;

  // The app takes on the colours and logo of the academy in view
  const brandSource =
    mode === "owner" ? academy : (activeStudent?.academy ?? null);
  const brandKey = loading ? undefined : JSON.stringify(toBrand(brandSource));
  useEffect(() => {
    if (brandKey !== undefined) setBrand(JSON.parse(brandKey));
  }, [brandKey]);

  const value: AppState = {
    loading,
    mode,
    modes,
    setMode: (m) => {
      setStoredMode(m);
      AsyncStorage.setItem(MODE_KEY, m).catch(() => {});
    },
    team,
    academy,
    setAcademyId: (id) => {
      setAcademyIdState(id);
      AsyncStorage.setItem(ACADEMY_KEY, id).catch(() => {});
    },
    memberships,
    children,
    childLinks,
    invites,
    activeStudentId: activeStudent?.id ?? null,
    setActiveStudentId: (id) => {
      setStudentIdState(id);
      AsyncStorage.setItem(STUDENT_KEY, id).catch(() => {});
    },
    activeStudent,
    reload,
  };
  return <Ctx.Provider value={value}>{kids}</Ctx.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp must be used inside AppStateProvider");
  return ctx;
}

export const MODE_LABEL: Record<Mode, string> = {
  owner: "Academy",
  student: "Student",
  parent: "Parent",
};
