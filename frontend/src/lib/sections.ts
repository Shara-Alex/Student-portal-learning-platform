/**
 * A module's sections are its pages, shown as tabs above the page (Students: Students / Classes / Guardians).
 * The chosen one lives in the address bar as ?tab=classes, so a page can be bookmarked or refreshed.
 */
import { useMe } from "@/modules/core/api";
import type { Me, Role } from "@/modules/core/types";
import { useSearchParams } from "react-router-dom";

export interface Section {
  key: string;
  label: string;
  roles?: Role[];                // leave out = everyone who can open the module
  when?: (me: Me) => boolean;    // a finer test than the role, e.g. "only heads of department"
  hidden?: boolean;              // can be opened by a link (?tab=key) but is left out of the tabs
}

/** Which sections this user may see as tabs, and which one is open now (default: the first tab). */
export function useSections(sections: Section[]) {
  const me = useMe().data;
  const [params] = useSearchParams();
  const allowed = sections.filter((s) => (!s.roles || (me && s.roles.includes(me.role))) && (!s.when || (me && s.when(me))));
  const visible = allowed.filter((s) => !s.hidden);
  const wanted = params.get("tab");
  // A hidden section still counts when the address asks for it; it just never appears as a tab.
  const current = allowed.find((s) => s.key === wanted)?.key ?? visible[0]?.key ?? "";
  return { visible, current };
}
