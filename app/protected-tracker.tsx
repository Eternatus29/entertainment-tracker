import Tracker, { type TrackerPage } from "@/app/tracker";
import { requirePageUser } from "@/lib/auth";

export default async function ProtectedTracker({
  page,
}: {
  page: TrackerPage;
}) {
  const user = await requirePageUser();
  return <Tracker page={page} userEmail={user.email} />;
}
