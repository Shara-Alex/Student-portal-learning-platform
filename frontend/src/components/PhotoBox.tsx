import { Button } from "@/components/ui/button";
import { Photo } from "@/components/ui/photo";

/**
 * Shows a person's photo with "choose a file" and "remove". Used on the student and staff forms.
 * It acts as soon as a file is chosen (like the school logo), separately from the form's Save button,
 * because a file has to be sent in its own kind of request.
 * Not a <form>, so it can sit beside one.
 */
export function PhotoBox({ url, has, name, busy, error, onPick, onRemove }: {
  url: string;
  has: boolean;
  name: string;
  busy: boolean;
  error?: string;
  onPick: (file: File) => void;
  onRemove: () => void;
}) {
  return (
    <div className="mt-4 space-y-2 border-t border-dashed border-line pt-3">
      <p className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">Photo</p>
      <div className="flex flex-wrap items-center gap-3">
        <Photo url={url} has={has} name={name} className="size-16" />
        <input type="file" accept="image/*" className="min-w-0 flex-1 text-sm" disabled={busy} onChange={(e) => e.target.files?.[0] && onPick(e.target.files[0])} />
        {has && <Button type="button" variant="default" busy={busy} onClick={() => window.confirm("Remove this photo?") && onRemove()}>Remove</Button>}
      </div>
      <p className="text-sm text-ink-muted">A picture up to 2 MB. Choosing a new file replaces the old one.</p>
      {error && <p className="text-sm text-marker">{error}</p>}
    </div>
  );
}
