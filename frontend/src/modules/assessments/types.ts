// Mirrors backend/apps/assessments/serializers.py and services.py. Keep them in sync.
import type { Tone } from "@/components/ui/badge";
import type { SubjectGroup } from "@/modules/academics/types";

export type Category = "coursework" | "exam";

export interface Assessment {
  id: number;
  assignment: number;
  term: number;
  name: string;
  category: Category;
  date: string;
  total_marks: number;
  subject_name: string;
  subject_group: SubjectGroup;
  school_class_name: string;
  has_paper: boolean;
  has_marking_scheme: boolean;
  marked_count: number;
}

/** The figures a set of marks boils down to. null = nothing marked yet (not zero). */
export interface Result {
  coursework: number | null;
  exam: number | null;
  final: number | null;
  grade: string;
  remark: string;
  passed: boolean | null;
}

export interface MarkbookRow extends Result {
  student: number;
  admission_number: string;
  full_name: string;
  marks: Record<string, number | null>; // assessment id -> score
  comment: string;
}

/** Where a class's marks are in the hand-in process. No hand-in yet = "draft". */
export type SubmissionStatus = "draft" | "submitted" | "returned" | "approved";

export interface Markbook {
  status: SubmissionStatus;
  note: string;     // the reviewer's reason, when the marks were returned
  locked: boolean;  // true = handed in, so this user may no longer change them
  assignment: { id: number; subject_name: string; subject_group: SubjectGroup; school_class_name: string; teacher: number; teacher_name: string };
  coursework_weight: number;
  pass_mark: number;
  assessments: Assessment[];
  rows: MarkbookRow[];
}

export interface GradeBand {
  id: number;
  symbol: string;
  min_percent: number;
  remark: string;
}
export type GradeBandInput = Omit<GradeBand, "id">;

export interface GradingSettings {
  coursework_weight: number;
  exam_weight: number;
  pass_mark: number;
}

export interface SubjectResult extends Result {
  subject_id: number;
  subject: string;
  group: SubjectGroup;
  teacher: string;
  // Only on a report card:
  position?: number | null;
  out_of?: number | null;
  comment?: string;
}

/** A student's whole term in figures. total = the subject finals added up; out_of = 100 per subject with a mark. */
export interface Totals {
  total: number | null;
  out_of: number;
  average: number | null;
  grade: string;
}

interface TermRef { id: number; name: string; year: string }
interface StudentRef { id: number; full_name: string; admission_number: string }

export interface ReportCard extends Totals {
  student: StudentRef;
  term: TermRef;
  school_class: string;
  class_teacher: string;
  coursework_weight: number;
  pass_mark: number;
  subjects: SubjectResult[];
  position: number | null; // place in the class on the average; equal averages share a place (1, 1, 3)
  class_size: number;      // how many classmates have an average
}

export interface Transcript {
  student: StudentRef;
  terms: ({ term: TermRef; subjects: SubjectResult[] } & Totals)[];
}

export interface ClassResult extends Totals {
  student: number;
  admission_number: string;
  full_name: string;
  subjects: number;
  position: number | null;
}

/** One cell of the markbook grid, as sent when saving. score null = clear the mark. */
export interface GridMark {
  assessment: number;
  student: number;
  score: number | null;
}

/** One class-subject on the hand-in screen: how far its marks have got. */
export interface SubmissionRow {
  assignment: number;
  subject: string;
  department: number | null;
  school_class: string;
  teacher: number;
  teacher_name: string;
  assessments: number;
  marks_entered: number;
  marks_expected: number;
  status: SubmissionStatus;
  submitted_at: string | null;
  reviewed_by: string;
  reviewed_at: string | null;
  note: string;
  can_review: boolean; // may THIS user approve or return it
  can_submit: boolean; // may THIS user hand it in
}

/** Homeroom's colour code for the hand-in steps: blue draft, yellow waiting, red sent back, green approved. */
export const SUBMISSION: Record<SubmissionStatus, { label: string; tone: Tone }> = {
  draft: { label: "Being entered", tone: "info" },
  submitted: { label: "Handed in", tone: "wait" },
  returned: { label: "Returned", tone: "bad" },
  approved: { label: "Approved", tone: "good" },
};
