import type { Metadata } from "next";
import Link from "next/link";
import PublicPolicyShell from "@/components/PublicPolicyShell";

export const metadata: Metadata = {
  title: "Terms of Service | Command Center Humas Tangsel",
  description:
    "Terms of Service for Command Center Humas Tangsel operated by Kantor Pertanahan Kota Tangerang Selatan.",
};

export default function TermsOfServicePage() {
  return (
    <PublicPolicyShell
      activeTab="terms"
      title="Terms of Service"
      subtitle="Terms governing authorized institutional use and Meta/Threads API integrations on Command Center Humas Tangsel."
      lastUpdated="December 2, 2026"
    >
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          1. Authorized Use
        </h2>
        <p>
          <strong>Command Center Humas Tangsel</strong> (
          <code>https://sscc.pantaukantahtangsel.web.id</code>) is a dedicated
          internal monitoring and public-communication coordination platform
          operated by{" "}
          <strong>Kantor Pertanahan Kota Tangerang Selatan</strong>. Access to
          operational dashboards is restricted to authorized institutional
          personnel under role-based access control.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          2. Platform Compliance
        </h2>
        <p>
          All integrations with Threads API and Meta Graph API operate strictly
          within the permissions explicitly approved by Meta and authorized by
          our official institutional accounts. Data retrieved via official APIs
          is used solely for public service responsiveness, issue monitoring,
          and internal reporting, and is never sold or repurposed for external
          advertising.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          3. Privacy &amp; Data Deletion
        </h2>
        <p>
          Use of this platform is also governed by our{" "}
          <Link
            href="/privacy"
            className="text-cyan-300 hover:text-cyan-200 underline"
          >
            Privacy Policy
          </Link>{" "}
          and{" "}
          <Link
            href="/data-deletion"
            className="text-cyan-300 hover:text-cyan-200 underline"
          >
            User Data Deletion Instructions
          </Link>
          .
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">4. Contact</h2>
        <p>
          Questions regarding these terms may be directed to{" "}
          <a
            href="mailto:elanganonymous@gmail.com"
            className="text-cyan-300 hover:text-cyan-200 underline"
          >
            elanganonymous@gmail.com
          </a>
          .
        </p>
      </section>
    </PublicPolicyShell>
  );
}
