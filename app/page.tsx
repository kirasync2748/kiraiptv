import { loadChannelCatalog } from "@/lib/channels-server";
import { KiraIptvApp } from "@/components/KiraIptvApp";

export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams?: Promise<{
    channel?: string;
  }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const catalog = loadChannelCatalog();
  const params = searchParams ? await searchParams : {};

  return <KiraIptvApp initialCatalog={catalog} initialChannelId={params.channel} />;
}
