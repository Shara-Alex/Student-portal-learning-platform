import { ADMIN, TEACHING } from "@/lib/roles";
import type { Section } from "@/lib/sections";

/** The Academics app's pages. The first one a user may see is where they land. */
export const sections: Section[] = [
  { key: "mine", label: "My timetable", roles: ["teacher"] },
  { key: "timetable", label: "Class timetables" }, // every member of staff
  { key: "assignments", label: "Who teaches what", roles: TEACHING },
  { key: "subjects", label: "Subjects", roles: TEACHING },
  // Kept out of the tabs on purpose: periods are set up once and rarely touched.
  // An admin opens this page from the "Set up periods" button on Class timetables.
  { key: "periods", label: "Periods", roles: ADMIN, hidden: true },
];
