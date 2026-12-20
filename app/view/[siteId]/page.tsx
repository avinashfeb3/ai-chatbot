import { Suspense } from "react";
import { WebsiteViewer } from "@/components/WebsiteViewer";

async function ViewContent({
  params,
}: {
  params: Promise<{ siteId: string }>;
}) {
  const { siteId } = await params;
  return <WebsiteViewer siteId={siteId} />;
}

export default function LiveWebsiteViewPage({
  params,
}: {
  params: Promise<{ siteId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center bg-gray-100 text-sm text-gray-500">
          Loading live website...
        </div>
      }
    >
      <ViewContent params={params} />
    </Suspense>
  );
}
