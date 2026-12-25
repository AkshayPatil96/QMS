'use client';

import type { SiteLanguage } from '@qms/types';
import { useParams } from 'next/navigation';
import { siteWords } from '@/lib/clinic-text';

export default function SiteError() {
  const { lang } = useParams<{ lang: SiteLanguage }>();
  const t = siteWords[lang] ?? siteWords.en;
  return (
    <main className="page-head">
      <h1>{t.failed}</h1>
      <p>{t.failedText}</p>
      <p className="buttons">
        <button
          className="button main"
          type="button"
          onClick={() => window.location.reload()}
        >
          {t.retry}
        </button>
      </p>
    </main>
  );
}
