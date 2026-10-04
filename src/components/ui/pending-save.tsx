import { USING_DEMO_DATA } from "@/lib/data";
import { Button } from "./button";

// Submit button for forms whose save path doesn't exist yet. While the app
// runs on demo data the button is disabled and says why.
export function PendingSave({ label, variant = "primary" }: { label: string; variant?: "primary" | "gold" }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="submit" variant={variant} disabled={USING_DEMO_DATA}>
        {label}
      </Button>
      {USING_DEMO_DATA && <span className="text-xs text-muted">Saving turns on once the database is connected.</span>}
    </div>
  );
}
