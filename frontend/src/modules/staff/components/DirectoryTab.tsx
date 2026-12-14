import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pager } from "@/components/ui/pager";
import { Select } from "@/components/ui/select";
import { EmptyRow } from "@/components/ui/skeleton";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useDepartments, useStaff } from "../api";
import { isFull, STATUS, type StaffStatus } from "../types";
import { StaffForm } from "./StaffForm";
import { StaffRecord } from "./StaffRecord";

/**
 * Who works at the school and how to reach them at work. Every member of staff can read it.
 * An admin opens a row to edit the full record; everyone else gets a read-only card.
 */
export function DirectoryTab({ canEdit }: { canEdit: boolean }) {
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [status, setStatus] = useState("active");
  const [page, setPage] = useState(1);
  // null = nothing open, "new" = adding, a number = that record
  const [openId, setOpenId] = useState<number | "new" | null>(null);

  const departments = useDepartments();
  const staff = useStaff({ search, department, status, page });
  const rows = staff.data?.results ?? [];
  // Look the open record up in the fresh list each time, so it always shows what is saved.
  const open = rows.find((m) => m.id === openId);

  // Changing a filter must send us back to page 1, or we could ask for a page that no longer exists.
  const filter = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Staff directory">
        {canEdit && <Button onClick={() => setOpenId("new")}><Plus size={16} /> Add staff member</Button>}
      </PageHeader>
      <div className="flex flex-wrap items-center gap-2">
        <Input className="max-w-xs" placeholder="Search name, job or employee no." value={search} onChange={(e) => filter(setSearch)(e.target.value)} />
        <Select className="w-52" aria-label="Department" value={department} onChange={(e) => filter(setDepartment)(e.target.value)}>
          <option value="">All departments</option>
          {departments.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <Select className="w-36" aria-label="Status" value={status} onChange={(e) => filter(setStatus)(e.target.value)}>
          <option value="">Any status</option>
          {(Object.keys(STATUS) as StaffStatus[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
        </Select>
      </div>

      <div className="overflow-x-auto">
        <table className="hr-list">
          <thead>
            <tr><th>Name</th><th>Emp. no.</th><th>Department</th><th>Work phone</th><th>Work email</th><th>Status</th></tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id} className="cursor-pointer" onClick={() => setOpenId(m.id)}>
                <td>
                  <div className="who">
                    <Avatar name={m.full_name} />
                    <span>{m.full_name}{m.job_title && <span className="block text-sm font-normal text-ink-muted">{m.job_title}</span>}</span>
                  </div>
                </td>
                <td className="font-mono">{m.employee_number}</td>
                <td>{m.department_name || "—"}</td>
                <td>{m.work_phone || "—"}</td>
                <td>{m.work_email || "—"}</td>
                <td><Badge tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Badge></td>
              </tr>
            ))}
            {!rows.length && <EmptyRow query={staff} colSpan={6}>No staff records found.</EmptyRow>}
          </tbody>
        </table>
      </div>
      <Pager data={staff.data} page={page} onPage={setPage} noun="staff member" />

      {openId === "new" && <StaffForm member={null} onClose={() => setOpenId(null)} />}
      {/* isFull: the server sent the private fields too, which it only does for an admin. */}
      {open && canEdit && isFull(open) && <StaffForm key={open.id} member={open} onClose={() => setOpenId(null)} />}
      {open && !canEdit && (
        <Modal title="Staff member" onClose={() => setOpenId(null)}>
          <StaffRecord member={open} />
          <div className="mt-4 flex justify-end"><Button variant="default" onClick={() => setOpenId(null)}>Close</Button></div>
        </Modal>
      )}
    </div>
  );
}
