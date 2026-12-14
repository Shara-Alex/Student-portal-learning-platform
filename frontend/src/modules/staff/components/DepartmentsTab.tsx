import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { EmptyRow } from "@/components/ui/skeleton";
import { errorText } from "@/lib/api";
import { useTeachers } from "@/modules/core/api";
import { Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useDeleteDepartment, useDepartments, useSaveDepartment } from "../api";
import type { Department } from "../types";

/** The school's departments. Naming a head is what makes a teacher an HOD: there is no separate role for it. */
export function DepartmentsTab({ canEdit }: { canEdit: boolean }) {
  const [editing, setEditing] = useState<Department | null | undefined>(undefined);
  const departments = useDepartments();
  const remove = useDeleteDepartment();
  const rows = departments.data ?? [];

  return (
    <div className="space-y-4">
      <PageHeader title="Departments">
        {canEdit && <Button onClick={() => setEditing(null)}><Plus size={16} /> Add department</Button>}
      </PageHeader>
      <p className="text-ink-muted">The head of a department reviews the marks of every subject placed in it (Academics, Subjects).</p>
      {remove.isError && <p className="text-sm text-marker">{errorText(remove.error)}</p>}
      <div className="overflow-x-auto">
        <table className="hr-list">
          <thead>
            <tr><th>Department</th><th>Head (HOD)</th><th className="num">Staff</th>{canEdit && <th />}</tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id}>
                <td className="font-bold">{d.name}</td>
                <td>{d.head_name || <span className="text-ink-muted">No head yet</span>}</td>
                <td className="num">{d.members}</td>
                {canEdit && (
                  <td className="whitespace-nowrap text-right">
                    <Button variant="ghost" onClick={() => setEditing(d)}>Edit</Button>
                    <Button variant="ghost" aria-label={`Delete ${d.name}`} onClick={() => window.confirm(`Delete the ${d.name} department? Its staff and subjects stay, but lose their department.`) && remove.mutate(d.id)}><Trash2 size={16} /></Button>
                  </td>
                )}
              </tr>
            ))}
            {!rows.length && <EmptyRow query={departments} colSpan={4}>No departments yet.</EmptyRow>}
          </tbody>
        </table>
      </div>
      {editing !== undefined && <DepartmentForm department={editing} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

function DepartmentForm({ department, onClose }: { department: Department | null; onClose: () => void }) {
  const teachers = useTeachers();
  const save = useSaveDepartment();
  const [name, setName] = useState(department?.name ?? "");
  const [head, setHead] = useState(department?.head ? String(department.head) : "");

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate({ id: department?.id, data: { name, head: head ? Number(head) : null } }, { onSuccess: onClose });
  }

  return (
    <Modal title={department ? `Edit ${department.name}` : "Add department"} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-3">
        <Field label="Name"><Input required placeholder="Sciences" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Head of department">
          <Select value={head} onChange={(e) => setHead(e.target.value)}>
            <option value="">No head yet</option>
            {teachers.data?.results.map((t) => <option key={t.id} value={t.id}>{t.full_name || t.username}</option>)}
          </Select>
        </Field>
        <p className="text-sm text-ink-muted">The head must be a teacher. They will approve or return the marks of this department's subjects, but never their own classes: an administrator reviews those.</p>
        {save.isError && <p className="text-sm text-marker">{errorText(save.error)}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="default" onClick={onClose}>Cancel</Button>
          <Button busy={save.isPending}>Save</Button>
        </div>
      </form>
    </Modal>
  );
}
