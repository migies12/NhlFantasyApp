import { InjuryData } from "@/components/InjuryData";
import { NewsData } from "@/components/NewsData";

/** Re-mounts on each top-level navigation, so the new page eases in (see .page-enter in globals.css). Also loads the injury report and player news for every player row. */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <InjuryData>
      <NewsData>
        <div className="page-enter">{children}</div>
      </NewsData>
    </InjuryData>
  );
}
