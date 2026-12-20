import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdminPanel } from "@/components/AdminPanel";
import { getAdminSession } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Admin Panel — Multi-Website AI Chatbot",
  description: "Manage multiple websites, sync URL data, and customize chatbots.",
};

async function AuthenticatedAdmin() {
  await connection();
  const session = await getAdminSession();
  if (!session) {
    redirect("/");
  }
  return <AdminPanel username={session.username} />;
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-gray-100 text-sm text-gray-500">
          Checking session...
        </div>
      }
    >
      <AuthenticatedAdmin />
    </Suspense>
  );
}
