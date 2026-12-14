// Mirrors backend/apps/staff/serializers.py. Keep them in sync.
import type { Tone } from "@/components/ui/badge";
import type { Role } from "@/modules/core/types";

export interface Department {
  id: number;
  name: string;
  head: number | null; // a teacher's user id. Being named here is what makes that teacher the HOD.
  head_name: string;
  members: number;     // how many staff records sit in this department
}
export type DepartmentInput = Pick<Department, "name" | "head">;

export type StaffStatus = "active" | "on_leave" | "left";
export type EmploymentType = "permanent" | "contract" | "part_time" | "temporary";

/** The staff directory: what every member of staff may see about a colleague. */
export interface StaffDirectory {
  id: number;
  employee_number: string;
  first_name: string;
  last_name: string;
  full_name: string;
  job_title: string;
  department: number | null;
  department_name: string;
  manager: number | null; // another staff record: who they report to
  manager_name: string;
  work_phone: string;
  work_email: string;
  has_photo: boolean;     // the picture itself is at /api/staff/members/<id>/photo/
  status: StaffStatus;
  user: number | null;    // their login, if they have one. A record does not need a login (a groundsman, a cook).
  username: string;
  role: Role | "";
}

/** The full employee record. Only an admin, or the person reading their own, is sent these extra fields. */
export interface StaffMember extends StaffDirectory {
  employment_type: EmploymentType;
  date_joined: string | null;
  contract_end: string | null;
  qualifications: string; // one per line
  gender: "M" | "F" | "";
  date_of_birth: string | null;
  national_id: string;
  nationality: string;
  home_address: string;
  personal_phone: string;
  personal_email: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  emergency_contact_relationship: string;
  notes: string;
}

/** What we send when saving: the record without the fields the server works out. */
export type StaffInput = Omit<StaffMember, "id" | "full_name" | "department_name" | "manager_name" | "has_photo" | "username" | "role">;

/** Did the server send the private part too? (TypeScript then treats the record as a full StaffMember.) */
export const isFull = (m: StaffDirectory | StaffMember): m is StaffMember => "employment_type" in m;

export const STATUS: Record<StaffStatus, { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "good" },
  on_leave: { label: "On leave", tone: "wait" },
  left: { label: "Left", tone: "neutral" },
};

export const EMPLOYMENT: Record<EmploymentType, string> = {
  permanent: "Permanent",
  contract: "Fixed-term contract",
  part_time: "Part time",
  temporary: "Temporary / relief",
};
