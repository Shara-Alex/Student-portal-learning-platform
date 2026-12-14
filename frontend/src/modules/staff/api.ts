import { api, type Paginated } from "@/lib/api";
import { query, useRemove, useSave } from "@/lib/crud";
import type { User } from "@/modules/core/types";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Department, DepartmentInput, StaffDirectory, StaffInput, StaffMember } from "./types";

const BASE = "/api/staff";

// ---- Departments ----------------------------------------------------------
export const useDepartments = () =>
  useQuery({ queryKey: ["departments"], queryFn: () => api.get<Department[]>(`${BASE}/departments/`) });

// Changing a department's head changes who is an HOD, which changes what that person sees
// ("me") and whose marks they review ("submissions"). So those refetch too.
const HOD = ["departments", "staff", "subjects", "me", "submissions"];
export const useSaveDepartment = () => useSave<DepartmentInput, Department>(`${BASE}/departments`, HOD);
export const useDeleteDepartment = () => useRemove(`${BASE}/departments`, HOD);

// ---- Staff records --------------------------------------------------------
export interface StaffFilters {
  search?: string;
  department?: string;
  status?: string;
  page?: number;
  page_size?: number;
}

/** The directory. An admin is sent full records; everyone else gets the directory fields only. */
export const useStaff = (filters: StaffFilters, enabled = true) =>
  useQuery({
    queryKey: ["staff", filters],
    queryFn: () => api.get<Paginated<StaffDirectory | StaffMember>>(`${BASE}/members/${query({ ...filters })}`),
    placeholderData: keepPreviousData,
    enabled,
  });

/** The logged-in person's own full record. Only ask when /auth/me/ says they have one (staff_member is not null). */
export const useMyRecord = (enabled: boolean) =>
  useQuery({ queryKey: ["staff", "me"], queryFn: () => api.get<StaffMember>(`${BASE}/members/me/`), enabled });

export const useSaveStaff = () => useSave<StaffInput, StaffMember>(`${BASE}/members`, ["staff", "departments", "me"]);
export const useDeleteStaff = () => useRemove(`${BASE}/members`, ["staff", "departments", "me"]);

export const staffPhotoUrl = (id: number) => `${BASE}/members/${id}/photo/`;

/** Upload a photo (a File) or remove it (null). A file cannot travel as JSON, so an upload goes as FormData. */
export function useStaffPhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, file }: { id: number; file: File | null }) => {
      let body: FormData | { photo: null } = { photo: null };
      if (file) {
        body = new FormData();
        body.set("photo", file);
      }
      return api.patch<StaffMember>(`${BASE}/members/${id}/`, body);
    },
    onSuccess: () => ["staff", "photo"].forEach((key) => client.invalidateQueries({ queryKey: [key] })),
  });
}

/** Active logins, for linking a record to the login of the same person (admins only: the Users list is theirs). */
export const useLogins = () =>
  useQuery({ queryKey: ["users", "logins"], queryFn: () => api.get<Paginated<User>>("/api/core/users/?is_active=true&page_size=500") });
