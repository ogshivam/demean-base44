import { createFileRoute } from "@tanstack/react-router";
import { ConsentPage } from "@/components/auth/ConsentPage";

export const Route = createFileRoute("/oauth/consent")({
  ssr: false,
  head: () => ({ meta: [{ title: "Allow access — Demean" }, { name: "robots", content: "noindex" }] }),
  component: ConsentPage,
});