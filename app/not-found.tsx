import { Header } from "@/components/Header";
import { StatusPage } from "@/components/StatusPage";

export default function NotFound() {
  return (
    <>
      <Header />
      <StatusPage
        code="404"
        label="Signal Not Found"
        title="This channel or page could not be found"
        description="The stream URL or route you requested does not exist or may have moved in the updated broadcast directory."
        variant="not-found"
      />
    </>
  );
}
