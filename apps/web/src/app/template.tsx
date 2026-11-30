import { InjuryData } from "@/components/InjuryData";

/** Re-mounts on each top-level navigation, so the new page eases in (see .page-enter in globals.css). Also loads the injury report for every player row. */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <InjuryData>
      <div className="page-enter">{children}</div>
    </InjuryData>
  );
}
