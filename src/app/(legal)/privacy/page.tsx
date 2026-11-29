export const metadata = { title: "Privacy" };

// Template only: have this reviewed by a lawyer before launch (DPDP Act 2023, GDPR if you serve the EU).
export default function Privacy() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 text-sm leading-7 text-slate-700">
      <h1 className="mb-4 text-2xl font-semibold text-ink">Privacy policy (template)</h1>
      <p>We process workspace data (brand profiles, documents, content, leads and usage) only to provide the service. Integration credentials are encrypted at rest. We do not sell data or use customer content to train models.</p>
      <p className="mt-3">Data is stored with our sub-processors (hosting, database, AI model provider, email delivery). You can export or delete your workspace data at any time by contacting support.</p>
      <p className="mt-3">Grievance officer and contact details: add before launch.</p>
    </main>
  );
}
