import { redirect } from "next/navigation";

export default async function ExploreTagRedirect({
  params,
}: {
  params: Promise<{ name: string }>;
}) {
  const { name } = await params;
  redirect(`/tag/${encodeURIComponent(name)}`);
}
