import { ReaderScreen } from "@/components/ReaderScreen";

export default async function ReadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReaderScreen bookId={id} />;
}
