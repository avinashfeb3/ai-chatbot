import { connection } from "next/server";
import { getAdminSession, isUsingDefaultCredentials } from "@/lib/auth";

export async function GET() {
  await connection();
  const session = await getAdminSession();
  return Response.json({
    authenticated: Boolean(session),
    username: session?.username ?? null,
    usingDefaultCredentials: isUsingDefaultCredentials(),
  });
}
