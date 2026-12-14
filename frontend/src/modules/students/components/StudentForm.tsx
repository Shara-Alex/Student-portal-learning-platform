import { PhotoBox } from "@/components/PhotoBox";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { errorText } from "@/lib/api";
import { useState, type FormEvent } from "react";
import { studentPhotoUrl, useClasses, useSaveStudent, useStudentPhoto } from "../api";
import { BLOOD_GROUPS, type Gender, type Guardian, type Student, type StudentStatus } from "../types";
import { GuardianPicker } from "./GuardianPicker";
import { LoginBox } from "./LoginBox";

/** Add (student = null) or edit a student. */
export function StudentForm({ student, onClose }: { student: Student | null; onClose: () => void }) {
  const classes = useClasses();
  const save = useSaveStudent();
  const photo = useStudentPhoto();
  // After an upload the fresh record comes back from the server; until then, go by what we opened with.
  const hasPhoto = photo.data?.has_photo ?? student?.has_photo ?? false;

  const [form, setForm] = useState({
    admission_number: student?.admission_number ?? "",
    first_name: student?.first_name ?? "",
    last_name: student?.last_name ?? "",
    gender: (student?.gender ?? "M") as Gender,
    date_of_birth: student?.date_of_birth ?? "",
    admission_date: student?.admission_date ?? new Date().toISOString().slice(0, 10),
    status: (student?.status ?? "active") as StudentStatus,
    address: student?.address ?? "",
    blood_group: student?.blood_group ?? "",
    allergies: student?.allergies ?? "",
    medical_notes: student?.medical_notes ?? "",
    school_class: student?.current_class ? String(student.current_class) : "",
  });
  const [guardians, setGuardians] = useState<Guardian[]>(student?.guardian_details ?? []);

  // set("first_name") returns an onChange handler that updates just that one key.
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [key]: e.target.value });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate(
      {
        id: student?.id,
        data: {
          ...form,
          date_of_birth: form.date_of_birth || null, // the API wants null, not "", for "no date"
          school_class: form.school_class ? Number(form.school_class) : null,
          guardians: guardians.map((g) => g.id),
        },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Modal title={student ? `Edit ${student.full_name}` : "Add student"} onClose={onClose}>
      <form id="student-form" onSubmit={onSubmit} className="grid grid-cols-2 gap-3">
        <Field label="Admission number"><Input required value={form.admission_number} onChange={set("admission_number")} /></Field>
        <Field label="Class (current year)">
          <Select value={form.school_class} onChange={set("school_class")}>
            <option value="">Not placed</option>
            {classes.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="First name"><Input required value={form.first_name} onChange={set("first_name")} /></Field>
        <Field label="Last name"><Input required value={form.last_name} onChange={set("last_name")} /></Field>
        <Field label="Gender">
          <Select value={form.gender} onChange={set("gender")}>
            <option value="M">Male</option>
            <option value="F">Female</option>
          </Select>
        </Field>
        <Field label="Date of birth"><Input type="date" value={form.date_of_birth} onChange={set("date_of_birth")} /></Field>
        <Field label="Admission date"><Input type="date" required value={form.admission_date} onChange={set("admission_date")} /></Field>
        <Field label="Status">
          <Select value={form.status} onChange={set("status")}>
            <option value="active">Active</option>
            <option value="left">Left</option>
            <option value="graduated">Graduated</option>
          </Select>
        </Field>
        <div className="col-span-2">
          <Field label="Home address"><Input value={form.address} onChange={set("address")} /></Field>
        </div>

        {/* The dashed line is Homeroom's "ruled line" divider. */}
        <p className="col-span-2 mt-2 border-t border-dashed border-line pt-3 text-xs font-extrabold uppercase tracking-wider text-ink-muted">Medical</p>
        <Field label="Blood group">
          <Select value={form.blood_group} onChange={set("blood_group")}>
            <option value="">Not recorded</option>
            {BLOOD_GROUPS.map((b) => <option key={b} value={b}>{b}</option>)}
          </Select>
        </Field>
        <Field label="Allergies"><Input placeholder="e.g. peanuts, penicillin" value={form.allergies} onChange={set("allergies")} /></Field>
        <div className="col-span-2">
          <Field label="Medical notes"><Textarea placeholder="Conditions, medication, anything staff must know" value={form.medical_notes} onChange={set("medical_notes")} /></Field>
        </div>
      </form>

      {/* Outside the <form> on purpose: the picker opens its own guardian form,
          and HTML does not allow one form inside another. */}
      <div className="mt-4">
        <GuardianPicker selected={guardians} onChange={setGuardians} />
      </div>

      {student && (
        <PhotoBox
          url={studentPhotoUrl(student.id)}
          has={hasPhoto}
          name={student.full_name}
          busy={photo.isPending}
          error={photo.isError ? errorText(photo.error) : undefined}
          onPick={(file) => photo.mutate({ id: student.id, file })}
          onRemove={() => photo.mutate({ id: student.id, file: null })}
        />
      )}

      {student && <LoginBox kind="students" id={student.id} username={student.username} who="student" />}

      {save.isError && <p className="mt-3 text-sm text-marker">{errorText(save.error)}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <Button type="button" variant="default" onClick={onClose}>Cancel</Button>
        {/* form="student-form" links this button to the form above even though it sits outside it. */}
        <Button form="student-form" busy={save.isPending}>Save</Button>
      </div>
    </Modal>
  );
}
