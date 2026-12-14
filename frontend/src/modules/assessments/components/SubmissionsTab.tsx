import { TermPicker } from "@/components/TermPicker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Presets } from "@/components/ui/presets";
import { EmptyRow } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { errorText } from "@/lib/api";
import { useMe } from "@/modules/core/api";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useReviewMarks, useSubmissions, useSubmitMarks } from "../api";
import { SUBMISSION, type SubmissionRow, type SubmissionStatus } from "../types";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * Handing marks in, and checking them.
 *   A teacher sees their own classes and hands each one in.
 *   A head of department also sees the subjects in their department, and approves or returns them.
 *   An administrator sees everything and can reopen approved marks.
 * The server decides what each person may do; can_submit and can_review on every row say which buttons to show.
 */
export function SubmissionsTab() {
  const me = useMe().data;
  const [term, setTerm] = useState("");
  const [only, setOnly] = useState("");
  const [returning, setReturning] = useState<SubmissionRow | null>(null);
  const list = useSubmissions(term, !!term);
  const submit = useSubmitMarks();
  const review = useReviewMarks();
  const all = list.data?.rows ?? [];
  const rows = only ? all.filter((r) => r.status === only) : all;
  const termId = Number(term);
  const error = submit.error ?? review.error;
  const isAdmin = me?.role === "admin";
  const count = (status: SubmissionStatus) => all.filter((r) => r.status === status).length;

  function handIn(r: SubmissionRow) {
    const blank = r.marks_expected - r.marks_entered;
    const warning = blank > 0 ? ` ${blank} mark(s) are still blank.` : "";
    if (window.confirm(`Hand in ${r.school_class} ${r.subject}?${warning} The marks cannot be changed afterwards unless they are returned.`)) {
      submit.mutate({ assignment: r.assignment, term: termId });
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Hand-in and review" />
      <div className="flex flex-wrap items-center gap-2">
        <TermPicker value={term} onChange={setTerm} />
        <Presets
          label="Status"
          value={only}
          onChange={setOnly}
          options={[
            { key: "", label: `All (${all.length})` },
            { key: "submitted", label: `Handed in (${count("submitted")})` },
            { key: "returned", label: `Returned (${count("returned")})` },
            { key: "approved", label: `Approved (${count("approved")})` },
            { key: "draft", label: `Being entered (${count("draft")})` },
          ]}
        />
      </div>
      {error && <p className="text-sm text-marker">{errorText(error)}</p>}

      <div className="overflow-x-auto">
        <table className="hr-list">
          <thead>
            <tr><th>Class</th><th>Subject</th><th>Teacher</th><th className="num">Marks in</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const open = r.status === "draft" || r.status === "returned"; // the teacher can still change the marks
              return (
                <tr key={r.assignment}>
                  <td className="font-bold">{r.school_class}</td>
                  <td>{r.subject}</td>
                  <td>{r.teacher_name}</td>
                  <td className="num">{r.marks_entered} of {r.marks_expected}</td>
                  <td>
                    <Badge tone={SUBMISSION[r.status].tone}>{SUBMISSION[r.status].label}</Badge>
                    {/* One muted line of history under the badge: who did what, and the reviewer's note. */}
                    <span className="block text-sm text-ink-muted">
                      {r.status === "submitted" && r.submitted_at && `Handed in ${when(r.submitted_at)}`}
                      {(r.status === "approved" || r.status === "returned") && r.reviewed_by && `${r.reviewed_by}${r.reviewed_at ? `, ${when(r.reviewed_at)}` : ""}`}
                      {r.note && `: ${r.note}`}
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-right">
                    <Link to={`/assessments?class=${r.assignment}`} className="hr-btn hr-btn-ghost">Open marks</Link>
                    {r.can_submit && open && (
                      <Button variant="ghost" disabled={!r.marks_entered} title={r.marks_entered ? "" : "There are no marks to hand in yet"} onClick={() => handIn(r)}>Hand in</Button>
                    )}
                    {r.can_review && r.status === "submitted" && (
                      <>
                        <Button variant="ghost" onClick={() => review.mutate({ assignment: r.assignment, term: termId, decision: "approve", note: "" })}>Approve</Button>
                        <Button variant="ghost" onClick={() => setReturning(r)}>Return</Button>
                      </>
                    )}
                    {/* Only an administrator may reopen marks that were already approved. */}
                    {isAdmin && r.status === "approved" && <Button variant="ghost" onClick={() => setReturning(r)}>Reopen</Button>}
                  </td>
                </tr>
              );
            })}
            {!rows.length && <EmptyRow query={list} colSpan={6}>{only ? "Nothing with that status." : "No classes to show for this term."}</EmptyRow>}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-ink-muted">
        Marks go from the teacher to the head of the subject's department, who approves them or returns them with a note. A subject with no department is reviewed by an administrator.
      </p>
      {returning && <ReturnForm row={returning} term={termId} onClose={() => setReturning(null)} />}
    </div>
  );
}

/** Send marks back to the teacher. A note is required, so the teacher knows what to fix. */
function ReturnForm({ row, term, onClose }: { row: SubmissionRow; term: number; onClose: () => void }) {
  const review = useReviewMarks();
  const [note, setNote] = useState("");

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    review.mutate({ assignment: row.assignment, term, decision: "return", note }, { onSuccess: onClose });
  }

  return (
    <Modal title={`Return ${row.school_class} ${row.subject}`} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-3">
        <p className="text-sm text-ink-muted">{row.teacher_name} will be able to change these marks again, and will see your note on the markbook.</p>
        <Field label="What needs correcting?"><Textarea required rows={3} maxLength={300} autoFocus value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        {review.isError && <p className="text-sm text-marker">{errorText(review.error)}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="default" onClick={onClose}>Cancel</Button>
          <Button busy={review.isPending}>Return to teacher</Button>
        </div>
      </form>
    </Modal>
  );
}
