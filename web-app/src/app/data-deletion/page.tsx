import type { Metadata } from "next";
import Link from "next/link";
import PublicPolicyShell from "@/components/PublicPolicyShell";

export const metadata: Metadata = {
  title: "User Data Deletion | Command Center Humas Tangsel",
  description:
    "Step-by-step instructions to revoke access and request permanent deletion of user data from Command Center Humas Tangsel.",
};

export default function DataDeletionPage() {
  return (
    <PublicPolicyShell
      activeTab="data-deletion"
      title="User Data Deletion Instructions"
      subtitle="How to revoke Meta / Threads permissions and request deletion of any stored data associated with Command Center Humas Tangsel."
      lastUpdated="December 2, 2026"
    >
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          1. Application Overview
        </h2>
        <p>
          <strong>Command Center Humas Tangsel</strong> (
          <code>https://sscc.pantaukantahtangsel.web.id</code>) is an internal
          monitoring platform operated by{" "}
          <strong>Kantor Pertanahan Kota Tangerang Selatan</strong>. If you
          previously authorized our app via Threads or Facebook/Instagram or
          believe public post metadata referencing your account is stored in our
          system, you can revoke access and request deletion using the steps
          below.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          2. Revoke App Access on Threads or Meta
        </h2>
        <ul className="list-disc pl-5 space-y-1.5 text-[#d0d0d8]">
          <li>
            <strong>Threads:</strong> Open Threads &rarr;{" "}
            <strong>Settings &rarr; Account &rarr; Website permissions</strong>{" "}
            &rarr; locate <strong>Command Center Humas Tangsel</strong> &rarr;
            remove or revoke access.
          </li>
          <li>
            <strong>Facebook / Meta:</strong> Open Facebook &rarr;{" "}
            <strong>
              Settings &amp; Privacy &rarr; Settings &rarr; Apps and Websites
            </strong>{" "}
            &rarr; locate <strong>Command Center Humas Tangsel</strong> &rarr;
            click <strong>Remove</strong>.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          3. Immediate Token Removal (Administrators)
        </h2>
        <p>
          Authorized administrators can immediately purge stored API tokens
          inside the application by signing in at <code>/socmed</code>, opening
          the <strong>Kanal, Token &amp; Pantauan</strong> tab, clicking{" "}
          <strong>API</strong> on the Threads or Facebook card, and selecting{" "}
          <strong>Hapus Token Runtime</strong>.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          4. Request Permanent Deletion of Stored Records
        </h2>
        <div className="rounded-xl bg-[#222124] border border-white/12 p-4 space-y-2 text-xs sm:text-sm">
          <p>
            To request complete deletion of stored tokens, account identifiers,
            or archived post records from our database, email:
          </p>
          <p className="font-mono text-cyan-300">
            To:{" "}
            <a
              href="mailto:elanganonymous@gmail.com?subject=Data%20Deletion%20Request%20%E2%80%94%20Command%20Center%20Humas%20Tangsel"
              className="underline"
            >
              elanganonymous@gmail.com
            </a>
          </p>
          <p className="font-mono text-[#c2c2cc]">
            Subject: Data Deletion Request — Command Center Humas Tangsel
          </p>
          <p className="text-[#b8b8c0]">
            Include your Threads/Meta username (e.g. <code>@username</code>),
            App-Scoped User ID (if known), or the specific post URL/ID you wish
            to have removed.
          </p>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          5. Processing Timeline &amp; Confirmation
        </h2>
        <p>
          Verified deletion requests are processed and permanently purged from
          our PostgreSQL storage within <strong>7 business days</strong>. We
          will send a written confirmation reply to your email once deletion is
          complete. For further details on data handling, see our{" "}
          <Link
            href="/privacy"
            className="text-cyan-300 hover:text-cyan-200 underline"
          >
            Privacy Policy
          </Link>
          .
        </p>
      </section>
    </PublicPolicyShell>
  );
}
