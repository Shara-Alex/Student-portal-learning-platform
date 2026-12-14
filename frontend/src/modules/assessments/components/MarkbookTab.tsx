import { TermPicker } from "@/components/TermPicker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { SubjectTag } from "@/components/ui/subject-tag";
import { errorText } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useAssignments, useSubjects } from "@/modules/academics/api";
import { useMe } from "@/modules/core/api";
import { Paperclip, Plus, Send } from "lucide-react";
import { useEffect, useState, type KeyboardEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useMarkbook, useSaveComment, useSaveGrid, useSubmitMarks } from "../api";
import { SUBMISSION, type Assessment, type Markbook, type MarkbookRow } from "../types";
import { AssessmentForm } from "./AssessmentForm";

const pct = (value: number | null) => (value === null ? "—" : `${value}%`);

/** Marks typed but not saved yet. The key is "assessmentId-studentId"; null means "clear this mark". */
type Changes = Record<string, number | null>;
const cellKey = (assessment: number, student: number) => `${assessment}-${student}`;

/**
 * The teacher's mark sheet (Homeroom's Markbook): students down the side,
 * assessments across, typed straight into the grid like a spreadsheet.
 * Nothing is sent while typing. "Save marks" sends every changed cell in one request,
 * and "Hand in marks" passes the finished sheet to the HOD.
 */
export function MarkbookTab() {
  const me = useMe().data;
  const isTeacher = me?.role === "teacher";
  const isHod = isTeacher && me.hod_of.length > 0;
  // An ordinary teacher is sent only their own classes. An admin, and an HOD (who must read their department's sheets), get them all.
  const assignments = useAssignments(isTeacher && !isHod ? { teacher: "me" } : {}, !!me);
  const subjects = useSubjects();
  // An HOD's list: their own classes, plus every class of a subject in a department they head.
  const departmentOf = new Map((subjects.data ?? []).map((s) => [s.id, s.department]));
  const list = (assignments.data ?? []).filter((a) => !isHod || a.teacher === me.id || me.hod_of.includes(departmentOf.get(a.subject) ?? -1));

  // The chosen class and subject lives in the address (?class=12), like ?tab= does,
  // so a refresh, the Back button or a shared link all come back to the same mark sheet.
  const [params, setParams] = useSearchParams();
  const wanted = params.get("class") ?? "";
  const [term, setTermNow] = useState("");
  const [editing, setEditing] = useState<Assessment | null | undefined>(undefined);
  const [changes, setChanges] = useState<Changes>({});
  const unsaved = Object.keys(changes).length;

  // Use the one in the address if it is really in this user's list; otherwise fall back to the first.
  const assignmentId = list.some((a) => String(a.id) === wanted) ? wanted : String(list[0]?.id ?? "");
  const assignment = list.find((a) => String(a.id) === assignmentId);
  const book = useMarkbook(assignmentId, term);
  const saveGrid = useSaveGrid(assignmentId, term);
  const handIn = useSubmitMarks();
  // Only the subject's own teacher (or an admin) may type in the grid, and not once it is handed in.
  const mine = me?.role === "admin" || (!!assignment && assignment.teacher === me?.id);
  const canEdit = mine && !book.data?.locked;
  const status = book.data?.status ?? "draft";

  // Moving to another sheet would throw away unsaved typing, so ask first.
  const mayLeave = () => !unsaved || window.confirm(`${unsaved} mark(s) are not saved yet. Leave without saving them?`);
  function setChosen(id: string) {
    if (!mayLeave()) return;
    setChanges({});
    const next = new URLSearchParams(params);
    next.set("class", id);
    setParams(next, { replace: true });
  }
  function setTerm(id: string) {
    if (id === term || !mayLeave()) return;
    setChanges({});
    setTermNow(id);
  }
  // The same question if the tab is closed or refreshed. The browser shows its own standard wording.
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  // A score above the assessment's total (or below 0) would make the server refuse the whole save, so catch it here.
  const tooHigh = Object.entries(changes).filter(([key, score]) => {
    const total = book.data?.assessments.find((a) => a.id === Number(key.split("-")[0]))?.total_marks;
    return score !== null && total !== undefined && (score < 0 || score > total);
  }).length;

  function save() {
    const marks = Object.entries(changes).map(([key, score]) => {
      const [assessment, student] = key.split("-").map(Number);
      return { assessment, student, score };
    });
    saveGrid.mutate(marks, { onSuccess: () => setChanges({}) });
  }

  function submit() {
    if (!assignment) return;
    const name = `${assignment.school_class_name} ${assignment.subject_name}`;
    if (window.confirm(`Hand in the marks for ${name}? After this you cannot change them unless they are returned to you.`)) {
      handIn.mutate({ assignment: assignment.id, term: Number(term) });
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Markbook">
        {canEdit && term && (
          <div className="flex flex-wrap gap-2">
            <Button variant="default" onClick={() => setEditing(null)}><Plus size={16} /> Add assessment</Button>
            {/* The one green button: saving is what this screen is for. */}
            <Button busy={saveGrid.isPending} disabled={!unsaved || tooHigh > 0} onClick={save}>Save marks{unsaved > 0 && ` (${unsaved})`}</Button>
          </div>
        )}
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <Select className="w-64" aria-label="Class and subject" value={assignmentId} onChange={(e) => setChosen(e.target.value)}>
          {!list.length && <option value="">No classes to mark yet</option>}
          {list.map((a) => <option key={a.id} value={a.id}>{a.school_class_name} · {a.subject_name}</option>)}
        </Select>
        <TermPicker value={term} onChange={setTerm} year={assignment?.year} />
        {assignment && <SubjectTag group={assignment.subject_group}>{assignment.subject_name}</SubjectTag>}
        {assignment && <span className="text-sm text-ink-muted">{assignment.teacher_name}</span>}
        {book.data && <Badge tone={SUBMISSION[status].tone}>{SUBMISSION[status].label}</Badge>}
        {book.data && mine && (status === "draft" || status === "returned") && (
          <Button variant="default" className="ml-auto" busy={handIn.isPending} disabled={unsaved > 0} title={unsaved ? "Save your marks first" : ""} onClick={submit}>
            <Send size={16} /> Hand in marks
          </Button>
        )}
      </div>

      {status === "returned" && book.data?.note && (
        <p className="rounded-md bg-marker-soft px-4 py-3 text-marker"><b>Returned for correction.</b> {book.data.note}</p>
      )}
      {book.data?.locked && (
        <p className="rounded-md bg-bus-soft px-4 py-3 text-bus-ink">These marks have been handed in, so they can no longer be changed. Your HOD or an administrator can return them to you.</p>
      )}
      {tooHigh > 0 && <p className="text-sm text-marker">{tooHigh} mark(s) are more than the assessment is out of. Correct the cells in red before saving.</p>}
      {saveGrid.isError && <p className="text-sm text-marker">Nothing was saved. {errorText(saveGrid.error)}</p>}
      {handIn.isError && <p className="text-sm text-marker">{errorText(handIn.error)}</p>}

      {!assignments.isLoading && !list.length && (
        <Card className="text-ink-muted">
          {isTeacher ? "You have not been given any classes yet." : "Nothing to mark yet."} Classes and subjects are linked to teachers under Academics, Who teaches what.
        </Card>
      )}

      {book.isLoading && <Skeleton rows={5} title={false} />}
      {book.data && (
        <Grid
          book={book.data}
          term={Number(term)}
          canEdit={canEdit}
          changes={changes}
          // undefined = "back to what is saved", so the cell stops counting as changed.
          onChange={(key, score) => setChanges((old) => {
            const next = { ...old };
            if (score === undefined) delete next[key];
            else next[key] = score;
            return next;
          })}
          onEditAssessment={setEditing}
        />
      )}

      {editing !== undefined && assignment && (
        <AssessmentForm assessment={editing} assignment={assignment.id} term={Number(term)} canEdit={canEdit} onClose={() => setEditing(undefined)} />
      )}
    </div>
  );
}

interface GridProps {
  book: Markbook;
  term: number;
  canEdit: boolean;
  changes: Changes;
  onChange: (key: string, score: number | null | undefined) => void;
  onEditAssessment: (a: Assessment) => void;
}

function Grid({ book, term, canEdit, changes, onChange, onEditAssessment }: GridProps) {
  const saveComment = useSaveComment();

  if (!book.assessments.length) {
    return <Card className="text-ink-muted">No assessments this term yet.{canEdit && " Use Add assessment to set the first test."}</Card>;
  }
  if (!book.rows.length) {
    return <Card className="text-ink-muted">This class has no students yet. Place students in the class under Students.</Card>;
  }

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="hr-markbook">
          <thead>
            <tr>
              <th>Student</th>
              {book.assessments.map((a) => (
                <th key={a.id}>
                  {/* The heading opens the assessment: its details, question paper and marking scheme. */}
                  <button type="button" className="cursor-pointer text-right uppercase hover:text-board" onClick={() => onEditAssessment(a)} title="Open this assessment">
                    {a.name} {(a.has_paper || a.has_marking_scheme) && <Paperclip size={11} className="inline" />}
                    <small>/{a.total_marks} · {a.category === "exam" ? "exam" : "coursework"}</small>
                  </button>
                </th>
              ))}
              <th>Coursework</th>
              <th>Exam</th>
              <th>Term mark</th>
              <th>Grade</th>
              <th className="!text-left">Comment for the report</th>
            </tr>
          </thead>
          <tbody>
            {book.rows.map((row, rowIndex) => (
              <tr key={row.student}>
                <td className="whitespace-nowrap">{row.full_name}</td>
                {book.assessments.map((a, colIndex) => (
                  <MarkCell
                    key={a.id}
                    assessment={a}
                    row={row}
                    passMark={book.pass_mark}
                    canEdit={canEdit}
                    changes={changes}
                    onChange={onChange}
                    position={`${rowIndex}-${colIndex}`}
                    below={`${rowIndex + 1}-${colIndex}`}
                  />
                ))}
                <td className="avg">{pct(row.coursework)}</td>
                <td className="avg">{pct(row.exam)}</td>
                <td className={cn("avg", row.passed === false && "fail")}>{pct(row.final)}</td>
                <td className="avg">{row.grade || "—"}</td>
                <td className="!p-0 !text-left !font-sans">
                  <CommentCell
                    row={row}
                    canEdit={canEdit}
                    onSave={(text) => saveComment.mutate({ student: row.student, assignment: book.assignment.id, term, text })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {saveComment.isError && <p className="text-sm text-marker">{errorText(saveComment.error)}</p>}
      <p className="text-sm text-ink-muted">
        Term mark = coursework × {book.coursework_weight}% + exam × {100 - book.coursework_weight}%. Pass mark {book.pass_mark}%.
        {canEdit && " Type a mark and press Enter to move down to the next student. Changed cells are shaded blue and are only kept once you press Save marks; the term marks update then. Comments save as you leave the box."}
      </p>
    </div>
  );
}

interface MarkCellProps {
  assessment: Assessment;
  row: MarkbookRow;
  passMark: number;
  canEdit: boolean;
  changes: Changes;
  onChange: (key: string, score: number | null | undefined) => void;
  position: string; // "row-column", so Enter can find the cell underneath
  below: string;
}

/** One cell of the grid: a number you can type over. It is kept locally until Save marks is pressed. */
function MarkCell({ assessment, row, passMark, canEdit, changes, onChange, position, below }: MarkCellProps) {
  const key = cellKey(assessment.id, row.student);
  const saved = row.marks[String(assessment.id)] ?? null;
  const changed = key in changes;
  const value = changed ? changes[key] : saved; // what the cell holds now: the unsaved mark if there is one
  // While typing we keep our own copy of the text; null means "show the value".
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value === null ? "" : String(value));
  const failing = value !== null && (value / assessment.total_marks) * 100 < passMark;
  const invalid = value !== null && (value < 0 || value > assessment.total_marks);

  function commit() {
    if (draft === null) return;
    const text = draft.trim();
    const score = text === "" ? null : Number(text);
    setDraft(null);
    // Not a number: put the old value back and do nothing.
    if (score !== null && Number.isNaN(score)) return;
    // Typed back to the saved value: the cell is no longer a change.
    onChange(key, score === saved ? undefined : score);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      // Teachers enter one test at a time, so Enter goes DOWN to the next student.
      const next = document.querySelector<HTMLInputElement>(`[data-cell="${below}"]`);
      if (next) next.focus();
      else e.currentTarget.blur();
    }
    if (e.key === "Escape") {
      setDraft(null);
      e.currentTarget.blur();
    }
  }

  // Design rule: a failing mark is red TEXT, a missing mark is a yellow fill with a dash, the cell being edited is blue.
  const tone = cn((draft !== null || changed) && "edit", (invalid || (failing && !changed)) && "fail", value === null && !changed && draft === null && "missing");
  if (!canEdit) return <td className={tone}>{saved ?? "—"}</td>;

  return (
    <td className={cn("!p-0", tone)}>
      <input
        data-cell={position}
        inputMode="decimal"
        aria-label={`${row.full_name}, ${assessment.name}, out of ${assessment.total_marks}`}
        aria-invalid={invalid || undefined}
        className="w-full min-w-16 bg-transparent px-3 py-2 text-right font-mono text-inherit outline-none placeholder:text-bus-ink"
        placeholder="—"
        value={shown}
        onFocus={(e) => { setDraft(shown); e.currentTarget.select(); }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
      />
    </td>
  );
}

function CommentCell({ row, canEdit, onSave }: { row: MarkbookRow; canEdit: boolean; onSave: (text: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (!canEdit) return <span className="block px-3 py-2 text-ink-muted">{row.comment || "—"}</span>;
  return (
    <input
      aria-label={`Report comment for ${row.full_name}`}
      className="w-full min-w-64 bg-transparent px-3 py-2 outline-none focus:bg-pen-soft"
      placeholder="Write a comment…"
      maxLength={300}
      value={draft ?? row.comment}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && draft !== row.comment) onSave(draft);
        setDraft(null);
      }}
    />
  );
}
