import { Noto_Sans_Devanagari } from 'next/font/google';
import { RateCardView } from '@/features/public/rate-card';
import { rateCardLanguages } from '@/lib/presentation';

const devanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari'],
  weight: ['400', '600'],
});

export const metadata = { title: 'Fees and doctors' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    branch?: string | string[];
    lang?: string | string[];
  }>;
}) {
  const [{ slug }, { branch, lang }] = await Promise.all([
    params,
    searchParams,
  ]);
  const language = rateCardLanguages.find((code) => code === lang) ?? 'en';
  return (
    <div className={language === 'en' ? undefined : devanagari.className}>
      <RateCardView
        slug={slug}
        branch={typeof branch === 'string' ? branch : undefined}
        lang={language}
      />
    </div>
  );
}
