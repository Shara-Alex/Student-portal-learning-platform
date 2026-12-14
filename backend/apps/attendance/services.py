from collections import defaultdict

from .models import AttendanceRecord


def can_mark(user, school_class):
    """The register belongs to the class teacher. Admins may mark any class (to cover an absence)."""
    if user.role == "admin":
        return True
    return user.role == "teacher" and school_class.class_teacher_id == user.id


def tally(records):
    """records -> {student_id: {"present", "late", "absent", "days", "percent"}}"""
    counts = defaultdict(lambda: {"present": 0, "late": 0, "absent": 0})
    names = {"P": "present", "L": "late", "A": "absent"}
    for student_id, status in records:
        counts[student_id][names[status]] += 1
    for figures in counts.values():
        figures["days"] = figures["present"] + figures["late"] + figures["absent"]
        # Late still counts as attended.
        figures["percent"] = round(100 * (figures["present"] + figures["late"]) / figures["days"], 1)
    return counts


EMPTY = {"present": 0, "late": 0, "absent": 0, "days": 0, "percent": None}


def student_summary(student, term):
    records = AttendanceRecord.objects.filter(student=student, date__range=(term.start_date, term.end_date))
    figures = tally(records.values_list("student_id", "status")).get(student.id, EMPTY)
    recent = records.exclude(status="P")[:10]
    return {**figures, "recent": [{"date": r.date, "status": r.status, "note": r.note} for r in recent]}
