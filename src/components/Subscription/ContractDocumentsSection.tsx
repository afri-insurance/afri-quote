import { ExternalLink, FileText } from "lucide-react";

interface ContractDocumentsSectionProps {
  subscriptionId: string;
  generalTermsUrl: string;
}

/** The two documents to read before signing. Each one opens in a new tab. */
export function ContractDocumentsSection({
  subscriptionId,
  generalTermsUrl,
}: ContractDocumentsSectionProps) {
  const documents = [
    {
      href: `/souscription/${encodeURIComponent(subscriptionId)}/proposition`,
      title: "Voir le projet de contrat",
      description: "Vos informations, vos garanties et le détail de votre prime (PDF).",
    },
    {
      href: generalTermsUrl,
      title: "Lire les conditions générales",
      description: "Les règles qui s'appliquent à votre contrat (PDF).",
    },
  ];

  return (
    <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="space-y-1">
        <h2 className="text-lg font-bold text-brand-secondary">Votre contrat</h2>
        <p className="text-sm text-gray-600">
          Lisez ces deux documents avant de signer. Le projet de contrat est une
          proposition : le contrat définitif sera établi par l&apos;assureur.
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {documents.map((document) => (
          <li key={document.href}>
            <a
              href={document.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-full items-start gap-3 rounded-lg border border-gray-200 p-4 text-sm hover:border-brand-primary"
            >
              <FileText className="mt-0.5 h-5 w-5 shrink-0 text-brand-primary" aria-hidden />
              <span className="space-y-1">
                <span className="flex items-center gap-1.5 font-semibold text-brand-primary underline">
                  {document.title}
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
                </span>
                <span className="block text-gray-600">{document.description}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
