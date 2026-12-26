'use client';

import type {
  FeatureKey,
  OrganizationSubscription,
  WebsiteTier,
} from '@qms/types';
import {
  availableFeatures,
  feeLimitPaise,
  paiseToRupees,
  rupeesToPaise,
  websiteOffer,
} from '@qms/validation';
import { useId, useState, type InputHTMLAttributes } from 'react';
import { Input } from '@/components/input';
import type { FormValues } from '@/components/record-form';
import { count, featureLabels, websiteTierLabels } from '@/lib/presentation';

const features = Object.keys(featureLabels) as FeatureKey[];
const available: readonly FeatureKey[] = availableFeatures;
const needsQueue = 'Needs Tokens or Appointments';
const offers = {
  CHARGED: 'the website is charged',
  HOME_FREE: 'the home page is free',
  FULL_FREE: 'the full website is free',
};
const hasQueue = (on: FeatureKey[]) =>
  on.includes('TOKENS') || on.includes('APPOINTMENTS');

// The form keeps every value as text, so the onboarding wizard can carry it
// between steps with its other fields.
const chosen = (values: FormValues) =>
  (values.features ?? '').split(',').filter(Boolean) as FeatureKey[];

const tiers: [WebsiteTier, string][] = [
  ['HOME', 'One page, with Terms and Privacy.'],
  ['FULL', 'Every page, and pages the clinic adds.'],
  ['CUSTOM', 'Every page, in a design made for this clinic. Always charged.'],
];
const tierOf = (values: FormValues) =>
  (values.websiteTier || 'HOME') as WebsiteTier;

export const newPlan: FormValues = {
  features: 'TOKENS',
  price_TOKENS: '0',
  basePrice: '0',
  includedBranches: '1',
  extraBranchPrice: '0',
  graceDays: '7',
};

export function planValues(plan: OrganizationSubscription): FormValues {
  return {
    features: plan.features.map(({ feature }) => feature).join(','),
    ...Object.fromEntries(
      plan.features.flatMap(({ feature, pricePaise, endsOn }) => [
        [`price_${feature}`, paiseToRupees(pricePaise)],
        [`endsOn_${feature}`, endsOn ?? ''],
      ]),
    ),
    websiteTier:
      plan.features.find(({ feature }) => feature === 'WEBSITE')?.websiteTier ??
      '',
    basePrice: paiseToRupees(plan.basePricePaise),
    includedBranches: String(plan.includedBranches),
    extraBranchPrice: paiseToRupees(plan.extraBranchPricePaise),
    activeUntil: plan.activeUntil ?? '',
    graceDays: String(plan.graceDays),
    note: plan.note ?? '',
  };
}

export function planPayload(values: FormValues) {
  const paise = (name: string) => rupeesToPaise(values[name] || '0');
  return {
    features: chosen(values)
      .filter((feature) => available.includes(feature))
      .map((feature) => ({
        feature,
        ...(feature === 'WEBSITE' && {
          websiteTier: tierOf(values),
        }),
        pricePaise: paise(`price_${feature}`),
        endsOn: values[`endsOn_${feature}`] || null,
      })),
    basePricePaise: paise('basePrice'),
    includedBranches: Number(values.includedBranches),
    extraBranchPricePaise: paise('extraBranchPrice'),
    activeUntil: values.activeUntil || null,
    graceDays: Number(values.graceDays),
    note: values.note?.trim() || null,
  };
}

function Price(
  props: {
    label: string;
    name: string;
    values: FormValues;
    hint?: string;
  } & Pick<InputHTMLAttributes<HTMLInputElement>, 'defaultValue'>,
) {
  return (
    <Input
      type="number"
      min={0}
      max={feeLimitPaise / 100}
      step="0.01"
      required
      addon="₹"
      {...props}
    />
  );
}

export function PlanFields({ values }: { values: FormValues }) {
  const id = useId();
  const [on, setOn] = useState(() => chosen(values));
  const [dropped, setDropped] = useState(false);

  function toggle(feature: FeatureKey) {
    const next = on.includes(feature)
      ? on.filter((key) => key !== feature)
      : [...on, feature];
    // WhatsApp only sends token and appointment messages, so it goes with them.
    const drop = next.includes('WHATSAPP') && !hasQueue(next);
    setOn(drop ? next.filter((key) => key !== 'WHATSAPP') : next);
    setDropped(drop);
  }

  const others = on.filter((feature) => feature !== 'WEBSITE').length;
  const offer = `${count(others, 'other feature')}: ${offers[websiteOffer(others)]}.`;

  return (
    <>
      <input type="hidden" name="features" value={on.join(',')} />
      <div className="stack" role="group" aria-labelledby={`${id}-features`}>
        <span className="field-label" id={`${id}-features`}>
          Features
        </span>
        {features.map((feature) => {
          const label = featureLabels[feature];
          const addOn = feature === 'WHATSAPP';
          const later = !available.includes(feature);
          const hint = [later && 'Coming later', addOn && needsQueue]
            .filter(Boolean)
            .join('. ');
          return (
            <div className="stack-small" key={feature}>
              <div className="field">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={on.includes(feature)}
                    disabled={later || (addOn && !hasQueue(on))}
                    aria-describedby={hint ? `${id}-${feature}` : undefined}
                    onChange={() => toggle(feature)}
                  />
                  {label}
                  {addOn && ' (add-on)'}
                </label>
                {hint && (
                  <p className="field-hint" id={`${id}-${feature}`}>
                    {hint}
                  </p>
                )}
              </div>
              {feature === 'WEBSITE' && on.includes(feature) && (
                <div
                  className="stack-small"
                  role="radiogroup"
                  aria-label="Website size"
                >
                  {tiers.map(([tier, text]) => (
                    <label className="choice" key={tier}>
                      <input
                        type="radio"
                        name="websiteTier"
                        value={tier}
                        defaultChecked={tier === tierOf(values)}
                      />
                      <span>
                        <strong>{websiteTierLabels[tier]}</strong>
                        <small className="muted">{text}</small>
                      </span>
                    </label>
                  ))}
                  <p className="field-hint" role="status">
                    {offer} You set the price.
                  </p>
                  {values.websiteTier === 'CUSTOM' && (
                    <p className="field-hint">
                      Without Custom website, visitors see the basic design at
                      once.
                    </p>
                  )}
                </div>
              )}
              {on.includes(feature) && (
                <div className="form-grid">
                  <Price
                    label={`${label} price per month`}
                    name={`price_${feature}`}
                    values={{ [`price_${feature}`]: '0', ...values }}
                    hint="0 is free."
                  />
                  <Input
                    label={`${label} trial ends on`}
                    name={`endsOn_${feature}`}
                    type="date"
                    values={values}
                    hint="Optional. It turns off after this day."
                  />
                </div>
              )}
            </div>
          );
        })}
        <p className="field-hint" role="status">
          {dropped && `WhatsApp was turned off too. ${needsQueue}.`}
        </p>
      </div>
      <div className="form-grid">
        <Price
          label="Base price per month"
          name="basePrice"
          values={values}
          hint="Dashboard, doctors, staff and the rate card."
        />
        <Input
          label="Branches included"
          name="includedBranches"
          type="number"
          min={1}
          max={1000}
          required
          values={values}
        />
        <Price
          label="Price per extra branch"
          name="extraBranchPrice"
          values={values}
          hint="Per month, for each active branch above the included ones."
        />
        <Input
          label="Paid until"
          name="activeUntil"
          type="date"
          values={values}
          hint="Leave empty for no end date. Recording a payment moves it."
        />
        <Input
          label="Grace period in days"
          name="graceDays"
          type="number"
          min={0}
          max={90}
          required
          values={values}
          hint="Extra days after the paid-until date before the plan pauses."
        />
        <div className="field field-full">
          <label htmlFor={`${id}-note`}>Note</label>
          <textarea
            className="input"
            id={`${id}-note`}
            name="note"
            rows={2}
            maxLength={2000}
            defaultValue={values.note}
            aria-describedby={`${id}-note-hint`}
          />
          <p className="field-hint" id={`${id}-note-hint`}>
            Only platform administrators see this.
          </p>
        </div>
      </div>
    </>
  );
}
