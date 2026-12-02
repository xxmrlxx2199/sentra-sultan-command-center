import type { Metadata } from "next";
import Link from "next/link";
import PublicPolicyShell from "@/components/PublicPolicyShell";

export const metadata: Metadata = {
  title: "Privacy Policy | Command Center Humas Tangsel",
  description:
    "Official Privacy Policy for Command Center Humas Tangsel (Kantor Pertanahan Kota Tangerang Selatan) covering Threads API and Meta Graph API data handling.",
};

export default function PrivacyPolicyPage() {
  return (
    <PublicPolicyShell
      activeTab="privacy"
      title="Privacy Policy"
      subtitle="How Command Center Humas Tangsel accesses, processes, secures, and deletes data obtained through Meta and Threads APIs."
      lastUpdated="December 2, 2026"
    >
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          1. Application Identity &amp; Operator
        </h2>
        <p>
          <strong>Command Center Humas Tangsel</strong> (hosted at{" "}
          <code>https://sscc.pantaukantahtangsel.web.id</code>) is an internal
          public-communications monitoring dashboard operated by the Public
          Relations Team (<em>Humas</em>) of{" "}
          <strong>Kantor Pertanahan Kota Tangerang Selatan</strong> (Ministry of
          Agrarian Affairs and Spatial Planning / National Land Agency —
          ATR/BPN, Indonesia).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          2. Data We Access &amp; Collect
        </h2>
        <ul className="list-disc pl-5 space-y-1.5 text-[#d0d0d8]">
          <li>
            <strong>Authorized Institutional Account Data (Threads &amp; Meta):</strong>{" "}
            When authorized by our official administrator via Threads API (
            <code>threads_basic</code>, <code>threads_read_replies</code>,{" "}
            <code>threads_manage_insights</code>) or Meta Graph API, we retrieve
            our official institutional profile metadata, posts, replies, and
            aggregate engagement metrics for <code>@kantahtangsel</code>.
          </li>
          <li>
            <strong>
              Public Keyword Search &amp; Mentions (
              <code>threads_keyword_search</code> &amp;{" "}
              <code>threads_manage_mentions</code>):
            </strong>{" "}
            We query public Threads posts matching specific land-service
            keywords (such as <em>BPN Tangsel</em>, <em>Kantah Tangsel</em>, and{" "}
            <em>SULTANTARU</em>) and public Threads posts that explicitly tag or
            mention <code>@kantahtangsel</code> (<code>/v1.0/me/mentions</code>).
            For matched public posts, we store the post ID, public username
            handle, public text content, timestamp, and permalink.
          </li>
          <li>
            <strong>Internal Staff Authentication Data:</strong> Authorized
            internal personnel authenticate with role-based credentials (
            <code>admin</code>, <code>operator</code>, <code>viewer</code>) and
            HMAC-SHA256 signed HTTP-only session cookies.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          3. How We Use Collected Data
        </h2>
        <p>
          All retrieved data is used strictly for internal institutional
          communications monitoring, sentiment classification, and service-issue
          triage so our public service team can respond accurately and promptly
          to community inquiries regarding land administration in South
          Tangerang.
        </p>
        <p>
          We do <strong>not</strong> sell, rent, lease, or distribute social
          media user data to advertisers, data brokers, or third-party
          commercial platforms.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          4. Data Storage, Security &amp; Retention
        </h2>
        <ul className="list-disc pl-5 space-y-1.5 text-[#d0d0d8]">
          <li>
            API access tokens stored at runtime are encrypted at rest using
            authenticated encryption (<code>AES-256-GCM</code>).
          </li>
          <li>
            Monitoring records are stored in a private PostgreSQL database
            accessible only behind authenticated role-based access controls and
            HTTPS transport security.
          </li>
          <li>
            We retain retrieved social media records only as long as needed for
            official public-communications reporting and issue follow-up, or
            until removed upon a verified deletion request.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          5. User Rights &amp; Data Deletion
        </h2>
        <p>
          You may revoke app access directly via your Threads or Meta account
          settings or request deletion of stored records by following our{" "}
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
        <h2 className="text-base font-semibold text-white">
          6. Contact Information
        </h2>
        <p>
          For privacy questions, access revocation, or data deletion inquiries,
          contact our dashboard administrator at{" "}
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
