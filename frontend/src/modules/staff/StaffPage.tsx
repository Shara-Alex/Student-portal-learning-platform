import { useSections } from "@/lib/sections";
import { useMe } from "@/modules/core/api";
import { DepartmentsTab } from "./components/DepartmentsTab";
import { DirectoryTab } from "./components/DirectoryTab";
import { MyRecordTab } from "./components/MyRecordTab";
import { sections } from "./sections";

/** The Staff app: who works here, the departments they sit in, and your own employee record. */
export function StaffPage() {
  const { current } = useSections(sections);
  const canEdit = useMe().data?.role === "admin"; // everyone on staff reads; only an admin changes
  if (current === "departments") return <DepartmentsTab canEdit={canEdit} />;
  if (current === "mine") return <MyRecordTab />;
  return <DirectoryTab canEdit={canEdit} />;
}
