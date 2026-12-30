import { ChallengeForm } from "@/components/friends/challenge-form";
import { loadChallenges } from "@/lib/friends-data";
import { circleForPage } from "@/lib/friends-page";

export default async function NouveauDefiPage({ searchParams }: { searchParams: Promise<{ ami?: string | string[] }> }) {
  const page = await circleForPage(), { ami } = await searchParams;
  if (!page) return null;
  const busy = new Set((await loadChallenges(page.circle, page.today)).map((challenge) => challenge.friendId));
  return <ChallengeForm first={typeof ami === "string" ? ami : null} friends={page.circle.friends.filter((friend) => !friend.off).map(({ id, name, avatar, color }) => ({ id, name, avatar, color, busy: busy.has(id) }))} />;
}
