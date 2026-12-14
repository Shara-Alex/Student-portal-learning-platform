import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/modules/core/api";
import { useMyRecord } from "../api";
import { StaffRecord } from "./StaffRecord";

/** Your own employee record, in full. Read-only: an administrator keeps it up to date. */
export function MyRecordTab() {
  const me = useMe().data;
  // /auth/me/ already says whether a record is linked, so we only ask for it when there is one.
  const record = useMyRecord(!!me?.staff_member);

  return (
    <div className="space-y-4">
      <PageHeader title="My record" />
      {me && !me.staff_member && <Card className="text-ink-muted">No employee record is linked to your login yet. Ask an administrator to link it under Staff, Directory.</Card>}
      {record.isLoading && <Skeleton />}
      {record.data && (
        <>
          <Card className="max-w-2xl"><StaffRecord member={record.data} /></Card>
          <p className="text-sm text-ink-muted">Only you and the administrators can see the employment, personal and emergency parts. To correct anything, ask an administrator.</p>
        </>
      )}
    </div>
  );
}
