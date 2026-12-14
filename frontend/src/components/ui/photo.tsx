import { usePhoto } from "@/lib/photo";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";

/**
 * A person's photo, or their initials when there is none (or while it loads).
 * `url` is the protected photo address; `has` comes from the record's has_photo.
 */
export function Photo({ url, has, name, className }: { url: string; has: boolean; name: string; className?: string }) {
  const photo = usePhoto(url, has);
  if (has && photo.data) return <img src={photo.data} alt={`Photo of ${name}`} className={cn("size-8 shrink-0 rounded-full object-cover", className)} />;
  return <Avatar name={name} />;
}
