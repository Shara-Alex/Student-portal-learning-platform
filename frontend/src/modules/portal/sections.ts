import type { Section } from "@/lib/sections";

/** What a family may look at. Everything here is view-only: parent and student accounts cannot change anything. */
export const sections: Section[] = [
  { key: "results", label: "Marks" },
  { key: "attendance", label: "Attendance" },
  { key: "fees", label: "Fees" },
  { key: "timetable", label: "Timetable and teachers" },
];
