import { PhotoBox } from "@/components/PhotoBox";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { errorText } from "@/lib/api";
import { ALL_STAFF, ROLE_LABELS } from "@/lib/roles";
import { useState, type FormEvent } from "react";
import { staffPhotoUrl, useDepartments, useLogins, useSaveStaff, useStaff, useStaffPhoto } from "../api";
import { EMPLOYMENT, STATUS, type EmploymentType, type StaffMember, type StaffStatus } from "../types";

/** Add (member = null) or edit an employee record. Admins only. */
export function StaffForm({ member, onClose }: { member: StaffMember | null; onClose: () => void }) {
  const departments = useDepartments();
  const colleagues = useStaff({ page_size: 500 }); // for "reports to", and to know which logins are already linked
  const logins = useLogins();
  const save = useSaveStaff();
  const photo = useStaffPhoto();

  // Every box holds text while you type. Numbers and dates are converted once, when saving.
  const [form, setForm] = useState({
    employee_number: member?.employee_number ?? "",
    first_name: member?.first_name ?? "",
    last_name: member?.last_name ?? "",
    job_title: member?.job_title ?? "",
    department: member?.department ? String(member.department) : "",
    manager: member?.manager ? String(member.manager) : "",
    user: member?.user ? String(member.user) : "",
    work_phone: member?.work_phone ?? "",
    work_email: member?.work_email ?? "",
    status: (member?.status ?? "active") as StaffStatus,
    employment_type: (member?.employment_type ?? "permanent") as EmploymentType,
    date_joined: member?.date_joined ?? "",
    contract_end: member?.contract_end ?? "",
    qualifications: member?.qualifications ?? "",
    gender: (member?.gender ?? "") as "M" | "F" | "",
    date_of_birth: member?.date_of_birth ?? "",
    national_id: member?.national_id ?? "",
    nationality: member?.nationality ?? "",
    home_address: member?.home_address ?? "",
    personal_phone: member?.personal_phone ?? "",
    personal_email: member?.personal_email ?? "",
    emergency_contact_name: member?.emergency_contact_name ?? "",
    emergency_contact_phone: member?.emergency_contact_phone ?? "",
    emergency_contact_relationship: member?.emergency_contact_relationship ?? "",
    notes: member?.notes ?? "",
  });
  // set("first_name") returns an onChange handler that updates just that one key.
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });

  const others = (colleagues.data?.results ?? []).filter((c) => c.id !== member?.id);
  // A login can belong to one record only, so logins already linked to someone else are left out.
  const taken = new Set(others.map((c) => c.user));
  const freeLogins = (logins.data?.results ?? []).filter((u) => ALL_STAFF.includes(u.role) && !taken.has(u.id));

  const id = (text: string) => (text ? Number(text) : null);
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate(
      {
        id: member?.id,
        data: {
          ...form,
          department: id(form.department),
          manager: id(form.manager),
          user: id(form.user),
          // The API wants null, not "", for "no date".
          date_joined: form.date_joined || null,
          contract_end: form.contract_end || null,
          date_of_birth: form.date_of_birth || null,
        },
      },
      { onSuccess: onClose },
    );
  }

  const heading = (text: string) => <p className="col-span-2 mt-2 border-t border-dashed border-line pt-3 text-xs font-extrabold uppercase tracking-wider text-ink-muted">{text}</p>;
  const wide = "col-span-2";
  // After an upload the fresh record comes back from the server; until then, go by what we opened with.
  const hasPhoto = photo.data?.has_photo ?? member?.has_photo ?? false;

  return (
    <Modal title={member ? `Edit ${member.full_name}` : "Add staff member"} onClose={onClose}>
      <form id="staff-form" onSubmit={onSubmit} className="grid grid-cols-2 gap-3">
        <Field label="Employee number"><Input required value={form.employee_number} onChange={set("employee_number")} /></Field>
        <Field label="Status">
          <Select value={form.status} onChange={set("status")}>
            {(Object.keys(STATUS) as StaffStatus[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
          </Select>
        </Field>
        <Field label="First name"><Input required value={form.first_name} onChange={set("first_name")} /></Field>
        <Field label="Last name"><Input required value={form.last_name} onChange={set("last_name")} /></Field>
        <Field label="Job title"><Input placeholder="Senior teacher" value={form.job_title} onChange={set("job_title")} /></Field>
        <Field label="Department">
          <Select value={form.department} onChange={set("department")}>
            <option value="">None</option>
            {departments.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
        </Field>
        <Field label="Reports to">
          <Select value={form.manager} onChange={set("manager")}>
            <option value="">Nobody</option>
            {others.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
          </Select>
        </Field>
        <Field label="Login (if they sign in)">
          <Select value={form.user} onChange={set("user")}>
            <option value="">No login</option>
            {freeLogins.map((u) => <option key={u.id} value={u.id}>{u.full_name || u.username} ({ROLE_LABELS[u.role]})</option>)}
          </Select>
        </Field>
        <Field label="Work phone"><Input value={form.work_phone} onChange={set("work_phone")} /></Field>
        <Field label="Work email"><Input type="email" value={form.work_email} onChange={set("work_email")} /></Field>

        {/* The dashed line is Homeroom's "ruled line" divider. Everything below it is private: admins and the person only. */}
        {heading("Employment (private)")}
        <Field label="Type">
          <Select value={form.employment_type} onChange={set("employment_type")}>
            {(Object.keys(EMPLOYMENT) as EmploymentType[]).map((t) => <option key={t} value={t}>{EMPLOYMENT[t]}</option>)}
          </Select>
        </Field>
        <Field label="Date joined"><Input type="date" value={form.date_joined} onChange={set("date_joined")} /></Field>
        <Field label="Contract ends (empty if permanent)"><Input type="date" value={form.contract_end} onChange={set("contract_end")} /></Field>
        <div className={wide}><Field label="Qualifications (one per line)"><Textarea rows={3} placeholder="BEd Mathematics, University of Zimbabwe, 2015" value={form.qualifications} onChange={set("qualifications")} /></Field></div>

        {heading("Personal (private)")}
        <Field label="Gender">
          <Select value={form.gender} onChange={set("gender")}>
            <option value="">Not recorded</option>
            <option value="M">Male</option>
            <option value="F">Female</option>
          </Select>
        </Field>
        <Field label="Date of birth"><Input type="date" value={form.date_of_birth} onChange={set("date_of_birth")} /></Field>
        <Field label="National ID"><Input value={form.national_id} onChange={set("national_id")} /></Field>
        <Field label="Nationality"><Input value={form.nationality} onChange={set("nationality")} /></Field>
        <Field label="Personal phone"><Input value={form.personal_phone} onChange={set("personal_phone")} /></Field>
        <Field label="Personal email"><Input type="email" value={form.personal_email} onChange={set("personal_email")} /></Field>
        <div className={wide}><Field label="Home address"><Textarea value={form.home_address} onChange={set("home_address")} /></Field></div>

        {heading("Emergency contact (private)")}
        <Field label="Name"><Input value={form.emergency_contact_name} onChange={set("emergency_contact_name")} /></Field>
        <Field label="Relationship"><Input placeholder="Spouse" value={form.emergency_contact_relationship} onChange={set("emergency_contact_relationship")} /></Field>
        <Field label="Phone"><Input value={form.emergency_contact_phone} onChange={set("emergency_contact_phone")} /></Field>
        <div className={wide}><Field label="Notes"><Textarea value={form.notes} onChange={set("notes")} /></Field></div>
      </form>

      {/* Outside the <form>: the photo is sent on its own, the moment a file is chosen. */}
      {member
        ? <PhotoBox
            url={staffPhotoUrl(member.id)}
            has={hasPhoto}
            name={member.full_name}
            busy={photo.isPending}
            error={photo.isError ? errorText(photo.error) : undefined}
            onPick={(file) => photo.mutate({ id: member.id, file })}
            onRemove={() => photo.mutate({ id: member.id, file: null })}
          />
        : <p className="mt-4 text-sm text-ink-muted">Save the record first; then open it again to add a photo.</p>}

      {save.isError && <p className="mt-3 text-sm text-marker">{errorText(save.error)}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <Button type="button" variant="default" onClick={onClose}>Cancel</Button>
        {/* form="staff-form" links this button to the form above even though it sits outside it. */}
        <Button form="staff-form" busy={save.isPending}>Save</Button>
      </div>
    </Modal>
  );
}
