'use client';

import { useState } from 'react';
import { PageHeading } from '@/components/ui';
import { useWorkspace } from '@/features/auth/workspace';

const demoToken = 'DEMO-001';

const steps = [
  {
    action: 'Join demo queue',
    queueStatus: 'Waiting · 3 ahead',
    title: 'Token confirmed',
    message: `Your queue token is ${demoToken}. There are 3 people ahead of you.`,
  },
  {
    action: 'Advance demo queue',
    queueStatus: 'Waiting · 2 ahead',
    title: 'Turn approaching',
    message: `There are 2 people ahead of token ${demoToken}. Please head back to the waiting area.`,
  },
  {
    action: 'Call demo token',
    queueStatus: 'Called',
    title: 'Now calling',
    message: `Token ${demoToken} is now being called. Please proceed to reception.`,
  },
];

export function NotificationsScreen() {
  const { membership } = useWorkspace();
  const organization = membership.organization;
  return <NotificationsDemo key={organization.id} name={organization.name} />;
}

function NotificationsDemo({ name }: { name: string }) {
  const [step, setStep] = useState(0);
  const next = steps[step];
  const current = steps[step - 1];

  return (
    <>
      <PageHeading
        title="Notifications"
        description="Try WhatsApp queue updates with a fictional token. Messages are simulated in this browser."
        action={<span className="badge">Demo mode</span>}
      />
      <div className="grid-2">
        <section className="card">
          <header className="card-header">
            <h2>Demo queue</h2>
          </header>
          <div className="card-body stack-small">
            <p role="status">
              {current
                ? `${demoToken} · ${current.queueStatus}`
                : 'Join the demo queue to create a token.'}
            </p>
            <div className="row">
              {next && (
                <button
                  className="btn btn-primary"
                  type="button"
                  onClick={() => setStep(step + 1)}
                >
                  {next.action}
                </button>
              )}
              <button
                className="btn"
                type="button"
                disabled={step === 0}
                onClick={() => setStep(0)}
              >
                Reset demo
              </button>
            </div>
          </div>
        </section>
        <section className="card">
          <header className="card-header">
            <div>
              <h2>Message history</h2>
              <p>{name} · WhatsApp demo</p>
            </div>
          </header>
          <div className="card-body" role="log" aria-label="Simulated messages">
            {step === 0 ? (
              <p className="muted">Queue updates will appear here.</p>
            ) : (
              <ol className="stack-small">
                {steps.slice(0, step).map(({ title, message }) => (
                  <li className="card card-body stack-small" key={title}>
                    <div className="row between">
                      <strong>{title}</strong>
                      <span className="badge">Simulated</span>
                    </div>
                    <p>{message}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
