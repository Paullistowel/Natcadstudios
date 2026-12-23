import Link from "next/link";
import { UPLOAD_POLICIES, MB } from "@/lib/storage/policy";

export const metadata = { title: "Privacy & data handling", description: "How Natcadstudios handles enquiry information and uploaded engineering files." };

const slug = (t: string) => t.toLowerCase().replace(/[^a-z]+/g, "-");

export default function PrivacyPage() {
  const p = UPLOAD_POLICIES.ENQUIRY_REFERENCE;
  const sections = [
    {
      t: "What we collect",
      d: "When you submit a brief we store the details you enter (contact information, organisation, project description, requirements, budget range and deadline), any reference files you attach, the time of submission and the IP address it came from (used for abuse prevention and rate limiting).",
    },
    {
      t: "Why we use it",
      d: "Only to assess your enquiry, contact you about it, prepare a consultation or quotation and — if the work is commissioned — to carry out the project. We do not sell your data or use your files to market our services.",
    },
    {
      t: "How files are stored",
      d: `Uploaded files are kept in private storage that is not publicly addressable. Each download is checked against your account or the reviewing engineer's permissions. Accepted formats: ${p.extensions.join(", ")}; up to ${p.maxFiles} files of ${Math.round(p.maxBytes / MB)} MB each.`,
    },
    {
      t: "Who can see it",
      d: "Enquiries are visible to Natcadstudios administrators and to the engineer assigned to review them. If a project is commissioned, reference files become available to that project's team. Client models are never made public without your explicit agreement.",
    },
    {
      t: "Emails",
      d: "We send a confirmation with your enquiry reference and notify our team internally. Every notification attempt is logged so we can see what was sent.",
    },
    {
      t: "Retention and your rights",
      d: "We keep enquiry data for as long as needed to respond and to meet record-keeping obligations. You can ask us to access, correct or delete your information by replying to your confirmation email and quoting your reference.",
    },
  ];
  return (
    <div className="grid gap-x-8 px-5 pb-20 pt-8 sm:px-8 lg:grid-cols-12 lg:px-10 lg:pb-32 lg:pt-[calc(var(--header-h)+2rem)]">
      <header className="lg:col-span-5">
        <div className="lg:sticky lg:top-[calc(var(--header-h)+2rem)]">
          <h1 className="max-w-[8ch] text-[clamp(3.2rem,7vw,8rem)] font-medium leading-[0.86] tracking-[-0.062em] text-ink">Privacy and data</h1>
          <nav aria-label="On this page" className="mt-10 hidden max-w-[340px] lg:block">
            <ul>{sections.map((s) => <li key={s.t} className="border-t border-ink/20"><a href={`#${slug(s.t)}`} className="flex min-h-11 items-center text-[15px] text-cyan underline-offset-4 hover:underline">{s.t}</a></li>)}</ul>
          </nav>
        </div>
      </header>
      <div className="mt-12 lg:col-span-6 lg:col-start-7 lg:mt-0">
        {sections.map((s) => (
          <section key={s.t} id={slug(s.t)} className="scroll-mt-[calc(var(--header-h)+1rem)] border-t border-ink/20 py-8 first:border-t-0 first:pt-0 lg:py-10">
            <h2 className="text-[clamp(1.6rem,2.3vw,2.4rem)] font-medium leading-[1] tracking-[-0.045em] text-ink">{s.t}</h2>
            <p className="mt-4 max-w-[64ch] text-[17px] leading-[1.6] text-ink-2">{s.d}</p>
          </section>
        ))}
        <p className="max-w-[64ch] border-t border-ink/20 pt-6 text-[15px] leading-[1.55] text-mist">
          This statement covers the public website and enquiry process. Questions about a commissioned project are handled through your{" "}
          <Link href="/login" className="text-cyan underline underline-offset-4">client workspace</Link>.
        </p>
      </div>
    </div>
  );
}
