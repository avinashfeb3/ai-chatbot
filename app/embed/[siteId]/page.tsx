import { Suspense } from "react";
import { PortfolioChatWidget } from "@/components/PortfolioChatWidget";

async function EmbedContent({
  params,
}: {
  params: Promise<{ siteId: string }>;
}) {
  const { siteId } = await params;
  return <PortfolioChatWidget siteId={siteId} embedded />;
}

export default function EmbedPage({
  params,
}: {
  params: Promise<{ siteId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center bg-gray-100 text-xs text-gray-500">
          Loading chat...
        </div>
      }
    >
      <EmbedContent params={params} />
    </Suspense>
  );
}
