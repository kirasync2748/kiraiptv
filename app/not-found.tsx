import { Header } from "@/components/Header";
import { StatusPage } from "@/components/StatusPage";

export default function NotFound() {
  return (
    <>
      <Header />
      <StatusPage
        code="404"
        label="Signal Not Found"
        title="This page could not be found"
        description="Check the address or return to Live TV to browse the channel directory."
        variant="not-found"
      />
    </>
  );
}
