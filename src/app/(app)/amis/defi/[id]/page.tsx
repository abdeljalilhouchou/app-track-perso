import { redirect } from "next/navigation";
import { ChallengeView } from "@/components/friends/challenge-view";
import { loadChallenges } from "@/lib/friends-data";
import { circleForPage } from "@/lib/friends-page";

export default async function DefiPage({ params }: { params: Promise<{ id: string }> }) {
  const page = await circleForPage(), { id } = await params;
  if (!page) return null;
  const challenge = (await loadChallenges(page.circle, page.today)).find((item) => item.id === id);
  const friend = challenge && page.circle.friends.find((item) => item.id === challenge.friendId);
  // Declined or stopped by the other person meanwhile.
  if (!challenge || !friend) redirect("/amis");
  return <ChallengeView key={`${challenge.id}-${challenge.status}`} challenge={challenge} friend={{ name: friend.name, color: friend.color, off: friend.off }} today={page.today} />;
}
