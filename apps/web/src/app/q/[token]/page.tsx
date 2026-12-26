'use client';

/**
 * Public quote page — the link the prospect receives by email or in the chat.
 * No login: the unguessable token in the URL gives access to this quote only.
 * The prospect can read it, download the PDF and accept it by typing their
 * full name (electronic signature).
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useParams } from 'next/navigation';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';

interface PublicQuote {
  company: string | null;
  brandColor: string | null;
  quoteNumber: string;
  title: string;
  status: string;
  customerName: string | null;
  currency: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  validUntil: string | null;
  createdAt: string;
  acceptedAt: string | null;
  signedBy: string | null;
  notes: string | null;
  lines: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    taxRate: number;
    lineTotal: number;
  }>;
}

const TEXT = {
  fr: {
    quote: 'Devis',
    for: 'Pour',
    validUntil: "Valable jusqu'au",
    product: 'Désignation',
    qty: 'Qté',
    unit: 'Prix unitaire HT',
    vat: 'TVA',
    total: 'Total HT',
    subtotal: 'Sous-total HT',
    discount: 'Remise',
    tax: 'TVA',
    grand: 'Total TTC',
    pdf: 'Télécharger le PDF',
    accept: 'Accepter et signer le devis',
    signLabel: 'Tapez votre nom complet pour signer électroniquement',
    signBtn: 'Je signe et j’accepte',
    signing: 'Signature…',
    accepted: 'Devis accepté',
    signedBy: 'Signé électroniquement par',
    on: 'le',
    notFound: 'Ce devis est introuvable ou le lien a expiré.',
    loading: 'Chargement du devis…',
    closed: 'Ce devis ne peut plus être accepté.',
    notes: 'Remarques',
    legal:
      'En signant, vous acceptez ce devis et ses conditions. Votre nom, la date et votre adresse IP sont enregistrés.',
  },
  en: {
    quote: 'Quote',
    for: 'For',
    validUntil: 'Valid until',
    product: 'Item',
    qty: 'Qty',
    unit: 'Unit price (excl. tax)',
    vat: 'Tax',
    total: 'Total (excl. tax)',
    subtotal: 'Subtotal (excl. tax)',
    discount: 'Discount',
    tax: 'Tax',
    grand: 'Total (incl. tax)',
    pdf: 'Download PDF',
    accept: 'Accept and sign this quote',
    signLabel: 'Type your full name to sign electronically',
    signBtn: 'Sign and accept',
    signing: 'Signing…',
    accepted: 'Quote accepted',
    signedBy: 'Electronically signed by',
    on: 'on',
    notFound: 'This quote cannot be found or the link has expired.',
    loading: 'Loading quote…',
    closed: 'This quote can no longer be accepted.',
    notes: 'Notes',
    legal:
      'By signing, you accept this quote and its terms. Your name, the date and your IP address are recorded.',
  },
};

function unwrap<T>(body: unknown): T {
  const b = body as { data?: T; success?: boolean };
  return (b && typeof b === 'object' && 'success' in b ? b.data : body) as T;
}

const subscribeToNothing = () => () => {};

export default function PublicQuotePage() {
  const { token } = useParams<{ token: string }>();
  const [quote, setQuote] = useState<PublicQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signer, setSigner] = useState('');
  const [signing, setSigning] = useState(false);
  const lang = useSyncExternalStore<'fr' | 'en'>(
    subscribeToNothing,
    () => (navigator.language.startsWith('fr') ? 'fr' : 'en'),
    () => 'fr',
  );
  const t = TEXT[lang];

  useEffect(() => {
    fetch(`${API}/quotes/public/${token}`)
      .then(async (r) => {
        if (!r.ok) throw new Error('not found');
        const q = unwrap<PublicQuote>(await r.json());
        setQuote(q);
        if (q.customerName && !q.customerName.startsWith('Visiteur')) {
          setSigner(q.customerName);
        }
      })
      .catch(() => setError('notFound'));
  }, [token]);

  const fmt = useMemo(() => {
    const locale = lang === 'fr' ? 'fr-FR' : 'en-GB';
    return {
      money: (n: number) =>
        `${n.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${quote?.currency ?? ''}`,
      date: (d: string | null) =>
        d
          ? new Date(d).toLocaleDateString(locale, {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })
          : '',
    };
  }, [lang, quote?.currency]);

  async function accept() {
    setSigning(true);
    setError(null);
    try {
      const r = await fetch(`${API}/quotes/public/${token}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signerName: signer.trim() }),
      });
      const body = await r.json();
      if (!r.ok) {
        const msg = body?.error?.message ?? body?.message;
        throw new Error(Array.isArray(msg) ? msg.join(', ') : msg);
      }
      setQuote(unwrap<PublicQuote>(body));
    } catch (e) {
      setError((e as Error).message || 'error');
    } finally {
      setSigning(false);
    }
  }

  const brand = quote?.brandColor ?? '#0F3D2E';
  const canAccept = quote && ['sent', 'viewed'].includes(quote.status);

  if (!quote) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-600">
        {error ? t.notFound : t.loading}
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 py-10 px-4 text-gray-800">
      <div className="mx-auto max-w-3xl rounded-2xl bg-white shadow-sm border border-gray-200 overflow-hidden">
        <header className="px-8 py-6 text-white" style={{ background: brand }}>
          <p className="text-sm opacity-80">{quote.company}</p>
          <h1 className="text-2xl font-bold mt-1">
            {t.quote} {quote.quoteNumber}
          </h1>
          <p className="mt-1 opacity-90">{quote.title}</p>
        </header>

        <section className="px-8 py-6 grid gap-2 sm:grid-cols-2 text-sm">
          {quote.customerName && (
            <p>
              <span className="text-gray-500">{t.for} :</span> <strong>{quote.customerName}</strong>
            </p>
          )}
          {quote.validUntil && (
            <p className="sm:text-right">
              <span className="text-gray-500">{t.validUntil} :</span>{' '}
              <strong>{fmt.date(quote.validUntil)}</strong>
            </p>
          )}
        </section>

        <div className="px-8 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-gray-500">
                <th className="py-2 font-medium">{t.product}</th>
                <th className="py-2 font-medium text-right">{t.qty}</th>
                <th className="py-2 font-medium text-right">{t.unit}</th>
                <th className="py-2 font-medium text-right">{t.vat}</th>
                <th className="py-2 font-medium text-right">{t.total}</th>
              </tr>
            </thead>
            <tbody>
              {quote.lines.map((l, i) => (
                <tr key={i} className="border-b border-gray-100">
                  <td className="py-3">{l.description}</td>
                  <td className="py-3 text-right">{l.quantity}</td>
                  <td className="py-3 text-right whitespace-nowrap">{fmt.money(l.unitPrice)}</td>
                  <td className="py-3 text-right">{l.taxRate} %</td>
                  <td className="py-3 text-right whitespace-nowrap">
                    {fmt.money(l.unitPrice * l.quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="px-8 py-6 flex justify-end">
          <dl className="w-full max-w-xs text-sm space-y-1">
            <div className="flex justify-between">
              <dt className="text-gray-500">{t.subtotal}</dt>
              <dd>{fmt.money(quote.subtotal)}</dd>
            </div>
            {quote.discountAmount > 0 && (
              <div className="flex justify-between">
                <dt className="text-gray-500">{t.discount}</dt>
                <dd>-{fmt.money(quote.discountAmount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-gray-500">{t.tax}</dt>
              <dd>{fmt.money(quote.taxAmount)}</dd>
            </div>
            <div className="flex justify-between border-t border-gray-200 pt-2 text-base font-bold">
              <dt>{t.grand}</dt>
              <dd style={{ color: brand }}>{fmt.money(quote.totalAmount)}</dd>
            </div>
          </dl>
        </section>

        {quote.notes && (
          <section className="px-8 pb-4 text-sm text-gray-600">
            <strong>{t.notes} :</strong> {quote.notes}
          </section>
        )}

        <footer className="px-8 py-6 bg-gray-50 border-t border-gray-200 space-y-4">
          <a
            href={`${API}/quotes/public/${token}/pdf`}
            target="_blank"
            rel="noreferrer"
            className="inline-block rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium hover:bg-gray-100"
          >
            📄 {t.pdf}
          </a>

          {quote.status === 'accepted' ? (
            <div className="rounded-lg bg-green-50 border border-green-200 p-4 text-green-800">
              <p className="font-semibold">✅ {t.accepted}</p>
              {quote.signedBy && (
                <p className="text-sm mt-1">
                  {t.signedBy} <strong>{quote.signedBy}</strong> {t.on} {fmt.date(quote.acceptedAt)}
                </p>
              )}
            </div>
          ) : canAccept ? (
            <div className="space-y-2">
              <p className="font-semibold">{t.accept}</p>
              <label className="block text-sm text-gray-600" htmlFor="signer">
                {t.signLabel}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="signer"
                  value={signer}
                  onChange={(e) => setSigner(e.target.value)}
                  className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-lg"
                  style={{ fontFamily: 'cursive' }}
                  maxLength={255}
                />
                <button
                  onClick={accept}
                  disabled={signing || signer.trim().length < 3}
                  className="rounded-lg px-5 py-2 font-semibold text-white disabled:opacity-50"
                  style={{ background: brand }}
                >
                  {signing ? t.signing : t.signBtn}
                </button>
              </div>
              <p className="text-xs text-gray-500">{t.legal}</p>
              {error && <p className="text-sm text-red-600">{error}</p>}
            </div>
          ) : (
            <p className="text-sm text-gray-500">{t.closed}</p>
          )}
        </footer>
      </div>
    </main>
  );
}
