import type { Metadata } from "next";
import { PrivacyContent } from "@/components/PrivacyContent";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "Lunaria stores library metadata locally, with no accounts or telemetry. Lunaria Eclipse for Windows can look up album covers online if you turn it on.",
  alternates: {
    canonical: "/privacy",
  },
  openGraph: {
    type: "article",
    url: "/privacy",
    title: "Privacy Policy | Lunaria",
    description:
      "No accounts or telemetry. Your library stays on your device, and the only online feature is off by default.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Privacy Policy | Lunaria",
    description:
      "No accounts or telemetry, and your library stays on your device.",
  },
};

export default function PrivacyPage() {
  return <PrivacyContent />;
}
