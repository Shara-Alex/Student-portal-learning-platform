import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

/**
 * A student's or staff member's photo, ready for <img src>.
 *
 * Why not a plain <img src="/api/.../photo/">? Those addresses need the login token, and an <img>
 * cannot send one. So we fetch the picture ourselves (api.blob), keep it in the browser's memory,
 * and get back a short local address ("blob:...") that an <img> can show.
 * Give enabled = false when the record has no photo, so no request is made at all.
 */
export function usePhoto(url: string, enabled: boolean) {
  return useQuery({
    queryKey: ["photo", url],
    queryFn: () => api.blob(url),
    enabled,
    staleTime: 5 * 60_000, // a photo rarely changes; uploads refetch it by invalidating "photo"
  });
}
