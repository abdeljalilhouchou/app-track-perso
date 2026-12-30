import { redirect } from "next/navigation";
import { ShareView } from "@/components/friends/share-view";
import { loadShareables } from "@/lib/friends-data";
import { circleForPage } from "@/lib/friends-page";

export default async function PartagePage({ params }: { params: Promise<{ id: string }> }) {
  const page = await circleForPage(), { id } = await params;
  if (!page) return null;
  const friend = page.circle.friends.find((item) => item.id === id);
  if (!friend) redirect("/amis");
  const mine = await loadShareables(page.today);
  return mine && <ShareView key={friend.id} friend={{ id: friend.id, name: friend.name, shares: friend.shares }} items={mine.items} week={mine.week} />;
}
