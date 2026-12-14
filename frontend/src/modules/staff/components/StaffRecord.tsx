import { Badge } from "@/components/ui/badge";
import { Photo } from "@/components/ui/photo";
import { ROLE_LABELS } from "@/lib/roles";
import type { ReactNode } from "react";
import { staffPhotoUrl } from "../api";
import { EMPLOYMENT, isFull, STATUS, type StaffDirectory, type StaffMember } from "../types";

const heading = (text: string) => <p className="mt-3 border-t border-dashed border-line pt-3 text-xs font-extrabold uppercase tracking-wider text-ink-muted">{text}</p>;
// One "label: value" line. Empty values are left out, so a short record stays short.
const row = (label: string, value: ReactNode) => !!value && (
  <div className="grid grid-cols-[140px_1fr] gap-3 py-1 max-sm:grid-cols-1 max-sm:gap-0">
    <span className="text-[14px] font-bold">{label}</span>
    <span className="whitespace-pre-line">{value}</span>
  </div>
);

/**
 * One employee record, read-only. Shows the directory part to everyone on staff, and the
 * private part only when the server sent it (to an admin, or to the person themselves).
 */
export function StaffRecord({ member: m }: { member: StaffDirectory | StaffMember }) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 pb-2">
        <Photo url={staffPhotoUrl(m.id)} has={m.has_photo} name={m.full_name} className="size-16" />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold">{m.full_name}</h2>
          <p className="text-ink-muted">{[m.job_title, m.department_name].filter(Boolean).join(" · ") || "No job title yet"}</p>
        </div>
        <Badge tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Badge>
      </div>

      {row("Employee no.", <span className="font-mono">{m.employee_number}</span>)}
      {row("Reports to", m.manager_name)}
      {row("Work phone", m.work_phone)}
      {row("Work email", m.work_email)}
      {row("Login", m.username && `${m.username} (${m.role ? ROLE_LABELS[m.role] : ""})`)}

      {isFull(m) && (
        <>
          {heading("Employment")}
          {row("Type", EMPLOYMENT[m.employment_type])}
          {row("Joined", m.date_joined)}
          {row("Contract ends", m.contract_end)}
          {row("Qualifications", m.qualifications)}

          {heading("Personal")}
          {row("Gender", m.gender === "M" ? "Male" : m.gender === "F" ? "Female" : "")}
          {row("Born", m.date_of_birth)}
          {row("National ID", m.national_id)}
          {row("Nationality", m.nationality)}
          {row("Home address", m.home_address)}
          {row("Personal phone", m.personal_phone)}
          {row("Personal email", m.personal_email)}

          {heading("Emergency contact")}
          {row("Name", m.emergency_contact_name)}
          {row("Relationship", m.emergency_contact_relationship)}
          {row("Phone", m.emergency_contact_phone)}
          {!m.emergency_contact_name && !m.emergency_contact_phone && <p className="py-1 text-sm text-ink-muted">None recorded.</p>}

          {m.notes && heading("Notes")}
          {m.notes && <p className="whitespace-pre-line py-1">{m.notes}</p>}
        </>
      )}
    </div>
  );
}
