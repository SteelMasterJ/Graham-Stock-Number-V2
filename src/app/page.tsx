import { Suspense } from "react";
import { GrahamWorkspace } from "@/components/GrahamWorkspace";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="pa-6 text-muted text-sm" role="status">
          Loading Graham Stock Number...
        </div>
      }
    >
      <GrahamWorkspace />
    </Suspense>
  );
}
