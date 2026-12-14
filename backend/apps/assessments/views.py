import os

from django.db import transaction
from django.db.models import Count, Q
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.academics.models import TeachingAssignment
from apps.audit import services as audit
from apps.core.models import Term
from apps.core.permissions import IsStaff, StaffReadAdminWrite
from apps.staff.services import departments_headed
from apps.students.models import SchoolClass, Student
from apps.students.services import class_students

from . import services
from .models import Assessment, AssessmentSettings, GradeScale, Mark, MarkSubmission, SubjectComment
from .permissions import AssessmentPermission, can_view_student
from .serializers import (
    AssessmentSerializer,
    AssessmentSettingsSerializer,
    GradeBandSerializer,
    GridMarkSerializer,
    MarkEntrySerializer,
    SubjectCommentSerializer,
    SubmissionSerializer,
)


def required(request, name, model):
    """Read ?name=<id> from the address and load that row, or answer with a clear 400 / 404."""
    value = request.query_params.get(name)
    if not value:
        raise serializers.ValidationError({name: "This is required."})
    return get_object_or_404(model, pk=value)


def check_open(user, assignment, term):
    """Stop a teacher changing marks they have already handed in. Admins may still correct them (and it is audited)."""
    if user.role != "admin" and services.is_locked(assignment, term):
        raise serializers.ValidationError(
            "These marks have been submitted, so they can no longer be changed. Ask your HOD or an administrator to return them."
        )


def save_marks(user, assessment, entries, in_class):
    """
    Check and save a list of {student, score, comment} for one assessment, and write the audit entries.
    Must be called inside transaction.atomic(), so a bad line anywhere undoes the whole save.
    """
    for entry in entries:
        if entry["student"] not in in_class:
            raise serializers.ValidationError("One of these students is not in this class.")
        if entry["score"] is not None and entry["score"] > assessment.total_marks:
            raise serializers.ValidationError(f"{assessment.name}: a score cannot be more than the total of {assessment.total_marks}.")
    # Read the marks as they are now, so the audit trail can say what each one was before.
    before = {mark.student_id: mark for mark in assessment.marks.all()}
    for entry in entries:
        Mark.objects.update_or_create(
            assessment=assessment, student_id=entry["student"],
            defaults={"score": entry["score"], "comment": entry["comment"]},
        )
    audit.log_marks(user, assessment, before, entries)


class GradeBandViewSet(viewsets.ModelViewSet):
    """/api/assessments/bands/  The school's grading scale. Staff read it, admins change it."""

    serializer_class = GradeBandSerializer
    permission_classes = [StaffReadAdminWrite]
    pagination_class = None

    def get_queryset(self):
        return GradeScale.default().bands.all()

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "scale": GradeScale.default()}

    def perform_create(self, serializer):
        serializer.save(scale=GradeScale.default())


class SettingsView(APIView):
    """GET/PUT /api/assessments/settings/  The coursework / exam split."""

    permission_classes = [StaffReadAdminWrite]

    def get(self, request):
        return Response(AssessmentSettingsSerializer(AssessmentSettings.current()).data)

    def put(self, request):
        serializer = AssessmentSettingsSerializer(AssessmentSettings.current(), data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class AssessmentViewSet(viewsets.ModelViewSet):
    """
    /api/assessments/assessments/?assignment=&term=
    /api/assessments/assessments/<id>/marks/                 GET the mark sheet, POST to save it
    /api/assessments/assessments/<id>/file/paper/            download (staff only)
    /api/assessments/assessments/<id>/file/marking_scheme/
    """

    serializer_class = AssessmentSerializer
    permission_classes = [AssessmentPermission]
    pagination_class = None

    def get_queryset(self):
        qs = Assessment.objects.select_related("assignment__subject", "assignment__school_class").annotate(
            marked_count=Count("marks", filter=Q(marks__score__isnull=False))
        )
        if self.action == "list":
            params = self.request.query_params
            if params.get("assignment"):
                qs = qs.filter(assignment_id=params["assignment"])
            if params.get("term"):
                qs = qs.filter(term_id=params["term"])
        return qs

    def perform_create(self, serializer):
        check_open(self.request.user, serializer.validated_data["assignment"], serializer.validated_data["term"])
        serializer.save()

    def perform_update(self, serializer):
        check_open(self.request.user, serializer.instance.assignment, serializer.instance.term)
        serializer.save()

    def perform_destroy(self, instance):
        check_open(self.request.user, instance.assignment, instance.term)
        # Deleting an assessment deletes its marks too, so it is recorded first, while the marks still exist.
        with transaction.atomic():
            audit.log_assessment_deleted(self.request.user, instance)
            instance.delete()

    def _mark_sheet(self, assessment):
        saved = {m.student_id: m for m in assessment.marks.all()}
        students = class_students(assessment.assignment.school_class, assessment.assignment.year)
        return {
            "assessment": AssessmentSerializer(assessment, context=self.get_serializer_context()).data,
            "rows": [
                {
                    "student": s.id,
                    "admission_number": s.admission_number,
                    "full_name": s.full_name,
                    "score": float(saved[s.id].score) if s.id in saved and saved[s.id].score is not None else None,
                    "comment": saved[s.id].comment if s.id in saved else "",
                }
                for s in students
            ],
        }

    @action(detail=True, methods=["get", "post"])
    def marks(self, request, pk=None):
        assessment = self.get_object()  # also checks "may this user change it?" on POST
        if request.method == "GET":
            return Response(self._mark_sheet(assessment))

        check_open(request.user, assessment.assignment, assessment.term)
        entries = MarkEntrySerializer(data=request.data.get("marks", []), many=True)
        entries.is_valid(raise_exception=True)
        in_class = set(
            class_students(assessment.assignment.school_class, assessment.assignment.year).values_list("id", flat=True)
        )
        # All or nothing: a half-saved mark sheet would be worse than none. The audit entries
        # are inside the same transaction, so they are saved together with the marks or not at all.
        with transaction.atomic():
            save_marks(request.user, assessment, entries.validated_data, in_class)
        return Response(self._mark_sheet(assessment))

    @action(detail=True, url_path=r"file/(?P<kind>paper|marking_scheme)")
    def file(self, request, pk=None, kind=None):
        stored = getattr(self.get_object(), kind)
        if not stored:
            raise NotFound("No file has been uploaded.")
        return FileResponse(stored.open("rb"), as_attachment=True, filename=os.path.basename(stored.name))


class GradebookView(APIView):
    """
    GET  /api/assessments/gradebook/?assignment=&term=   one class, one subject, one term, as a grid
    POST /api/assessments/gradebook/?assignment=&term=   save many cells of that grid in one go:
         {"marks": [{"assessment": 7, "student": 12, "score": 45}, ...]}
         Send only the cells that changed. A score of null clears the mark.
    """

    permission_classes = [IsStaff]

    def load(self, request):
        assignment = required(request, "assignment", TeachingAssignment.objects.select_related("subject", "school_class", "teacher", "year"))
        return assignment, required(request, "term", Term)

    def post(self, request):
        assignment, term = self.load(request)
        if request.user.role != "admin" and assignment.teacher_id != request.user.id:
            raise PermissionDenied("Only the teacher of this subject, or an administrator, can enter these marks.")
        check_open(request.user, assignment, term)
        cells = GridMarkSerializer(data=request.data.get("marks", []), many=True)
        cells.is_valid(raise_exception=True)

        assessments = {a.id: a for a in assignment.assessments.filter(term=term)}
        by_assessment = {}  # assessment id -> its lines
        for cell in cells.validated_data:
            if cell["assessment"] not in assessments:
                raise serializers.ValidationError("One of these assessments does not belong to this class, subject and term.")
            by_assessment.setdefault(cell["assessment"], []).append(cell)

        in_class = set(class_students(assignment.school_class, assignment.year).values_list("id", flat=True))
        with transaction.atomic():
            for assessment_id, lines in by_assessment.items():
                assessment = assessments[assessment_id]
                # The grid has no comment boxes, so keep whatever comment each mark already has.
                comments = dict(assessment.marks.values_list("student_id", "comment"))
                entries = [{"student": l["student"], "score": l["score"], "comment": comments.get(l["student"], "")} for l in lines]
                save_marks(request.user, assessment, entries, in_class)
        return self.get(request)

    def get(self, request):
        assignment, term = self.load(request)
        assessments, rows = services.gradebook(assignment, term)
        submission = MarkSubmission.objects.filter(assignment=assignment, term=term).first()
        counts = dict(
            Mark.objects.filter(assessment__in=assessments, score__isnull=False)
            .values_list("assessment_id").annotate(n=Count("id"))
        )
        for assessment in assessments:
            assessment.marked_count = counts.get(assessment.id, 0)
        return Response({
            "assignment": {
                "id": assignment.id,
                "subject_name": assignment.subject.name,
                "subject_group": assignment.subject.group,
                "school_class_name": assignment.school_class.name,
                "teacher": assignment.teacher_id,
                "teacher_name": str(assignment.teacher),
            },
            "coursework_weight": AssessmentSettings.current().coursework_weight,
            "pass_mark": AssessmentSettings.current().pass_mark,
            # draft = still being entered; submitted / approved = locked; returned = sent back to fix.
            "status": submission.status if submission else "draft",
            "note": submission.note if submission else "",
            "locked": request.user.role != "admin" and bool(submission and submission.status in MarkSubmission.LOCKED),
            "assessments": AssessmentSerializer(assessments, many=True, context={"request": request}).data,
            "rows": rows,
        })


class SubjectCommentView(APIView):
    """POST /api/assessments/comments/  Save the term comment for one student in one subject."""

    permission_classes = [IsStaff]

    def post(self, request):
        serializer = SubjectCommentSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        check_open(request.user, data["assignment"], data["term"])
        SubjectComment.objects.update_or_create(
            student=data["student"], assignment=data["assignment"], term=data["term"], defaults={"text": data["text"]}
        )
        return Response(serializer.data)


class SubmissionView(APIView):
    """
    Handing marks in, and checking them.

    GET  /api/assessments/submissions/?term=          progress of every class-subject the caller may see:
           admin   -> all of them
           an HOD  -> the subjects in their department(s), plus their own classes
           teacher -> their own classes
    POST /api/assessments/submissions/submit/         {assignment, term}                  the teacher hands in
    POST /api/assessments/submissions/review/         {assignment, term, decision, note}  decision = "approve" or "return"
    """

    permission_classes = [IsStaff]

    def visible(self, user, term):
        assignments = TeachingAssignment.objects.filter(year=term.year).select_related("subject", "school_class", "teacher", "year")
        if user.role == "admin":
            return assignments
        return assignments.filter(Q(teacher=user) | Q(subject__department__in=departments_headed(user)))

    def get(self, request):
        term = get_object_or_404(Term.objects.select_related("year"), pk=request.query_params["term"]) if request.query_params.get("term") \
            else Term.objects.select_related("year").filter(is_current=True).first()
        if term is None:
            raise serializers.ValidationError("There is no current term. Choose a term.")
        headed = departments_headed(request.user)
        lines = services.progress(self.visible(request.user, term), term)
        for line in lines:
            mine = line["teacher"] == request.user.id
            # Whether THIS user may approve or return the line. Nobody reviews their own marks, except an admin.
            line["can_review"] = request.user.role == "admin" or (line["department"] in headed and not mine)
            line["can_submit"] = mine or request.user.role == "admin"
        return Response({"term": term.id, "rows": lines})

    def load(self, request):
        form = SubmissionSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        return form.validated_data

    def post(self, request, step):
        data = self.load(request)
        assignment, term, user = data["assignment"], data["term"], request.user
        submission = MarkSubmission.objects.filter(assignment=assignment, term=term).first()
        where = f"{assignment.subject.name}, {assignment.school_class.name}, {term}"

        if step == "submit":
            if user.role != "admin" and assignment.teacher_id != user.id:
                raise PermissionDenied("Only the teacher of this subject can submit its marks.")
            if submission and submission.status in MarkSubmission.LOCKED:
                raise serializers.ValidationError("These marks have already been submitted.")
            line = services.progress([assignment], term)[0]
            if not line["marks_entered"]:
                raise serializers.ValidationError("There are no marks to submit yet.")
            with transaction.atomic():
                MarkSubmission.objects.update_or_create(
                    assignment=assignment, term=term,
                    defaults={"status": "submitted", "submitted_by": user, "submitted_at": timezone.now(),
                              "reviewed_by": None, "reviewed_at": None, "note": ""},
                )
                missing = line["marks_expected"] - line["marks_entered"]
                audit.record(user, audit.Action.MARKS_SUBMITTED, f"Submitted marks for {where}" + (f" ({missing} still blank)" if missing else ""),
                             target=assignment, target_type="marks")
        else:  # review
            department = assignment.subject.department_id
            is_hod = department in departments_headed(user) and assignment.teacher_id != user.id
            if user.role != "admin" and not is_hod:
                raise PermissionDenied("Only the head of this subject's department, or an administrator, can review these marks.")
            if submission is None or submission.status == "returned":
                raise serializers.ValidationError("These marks have not been submitted.")
            if submission.status == "approved" and user.role != "admin":
                raise serializers.ValidationError("These marks are already approved. Only an administrator can reopen them.")
            approve = data["decision"] == "approve"
            if not approve and not data["note"]:
                raise serializers.ValidationError({"note": "Say what needs correcting, so the teacher knows."})
            with transaction.atomic():
                submission.status = "approved" if approve else "returned"
                submission.reviewed_by, submission.reviewed_at, submission.note = user, timezone.now(), data["note"]
                submission.save()
                audit.record(
                    user, audit.Action.MARKS_APPROVED if approve else audit.Action.MARKS_RETURNED,
                    f"{'Approved' if approve else 'Returned'} marks for {where}" + (f": {data['note']}" if data["note"] else ""),
                    target=assignment, target_type="marks",
                )
        line = services.progress([assignment], term)[0]
        return Response(line)


class OutstandingView(APIView):
    """GET /api/assessments/outstanding/  This term's assessments that still have students without a mark."""

    permission_classes = [IsStaff]

    def get(self, request):
        current = Assessment.objects.filter(term__is_current=True).select_related(
            "assignment__subject", "assignment__school_class", "assignment__year"
        ).annotate(marked=Count("marks", filter=Q(marks__score__isnull=False)))
        if request.user.role == "teacher":
            current = current.filter(assignment__teacher=request.user)
        rows = []
        for assessment in current:
            assignment = assessment.assignment
            students = class_students(assignment.school_class, assignment.year).count()
            if assessment.marked < students:
                rows.append({
                    "id": assessment.id,
                    "name": assessment.name,
                    "assignment": assignment.id,
                    "subject_name": assignment.subject.name,
                    "school_class_name": assignment.school_class.name,
                    "marked": assessment.marked,
                    "students": students,
                })
        return Response(rows[:10])


class ClassResultsView(APIView):
    """GET /api/assessments/class-results/?school_class=&term=  One line per student."""

    permission_classes = [IsStaff]

    def get(self, request):
        school_class = required(request, "school_class", SchoolClass)
        term = required(request, "term", Term.objects.select_related("year"))
        return Response(services.class_results(school_class, term))


class StudentResultsView(APIView):
    """Shared by the report card and the transcript: load the student and check who is asking."""

    def get_student(self, request):
        student = required(request, "student", Student)
        if not can_view_student(request.user, student):
            raise PermissionDenied("You can only see your own child's results.")
        return student


class ReportCardView(StudentResultsView):
    """GET /api/assessments/report-card/?student=&term=  Staff, the student's guardians, or the student."""

    def get(self, request):
        student = self.get_student(request)
        term = required(request, "term", Term.objects.select_related("year"))
        return Response(services.report_card(student, term))


class TranscriptView(StudentResultsView):
    """GET /api/assessments/transcript/?student=  Every term on record."""

    def get(self, request):
        student = self.get_student(request)
        return Response({
            "student": {"id": student.id, "full_name": student.full_name, "admission_number": student.admission_number},
            "terms": services.transcript(student),
        })
