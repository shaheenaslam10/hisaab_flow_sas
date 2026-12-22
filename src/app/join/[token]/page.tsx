import { JoinInviteClient } from "@/components/people/join-invite-client";

export const instant = false;

export default async function JoinInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <JoinInviteClient token={token} />;
}
