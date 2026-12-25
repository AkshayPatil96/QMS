const { Headers, Request, Response, URL } = globalThis;

/** Answers the requests for Vercel's API from memory, so nothing leaves the computer. */
export function fakeVercel() {
  const real = globalThis.fetch;
  const state = {
    /** The project's domains by name. */
    domains: new Map(),
    /** Names whose DNS is right. */
    pointed: new Set(),
    /** Domains that need a TXT record first. */
    unproven: new Set(),
    /** Domains of another project. */
    foreign: new Set(),
    /** A status that every request gets instead of its answer. */
    down: 0,
    restore: () => (globalThis.fetch = real),
  };
  const answer = (status, body) => Response.json(body, { status });
  const failure = (status, message) =>
    answer(status, { error: { code: 'test', message } });
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.hostname !== 'api.vercel.com') return real(input, init);
    if (new Headers(init.headers).get('authorization') !== 'Bearer test-token')
      return failure(403, 'Not authorized');
    if (state.down) return failure(state.down, 'Broken');

    const config = /^\/v6\/domains\/([^/]+)\/config$/.exec(url.pathname);
    if (config)
      return answer(200, {
        misconfigured: !state.pointed.has(config[1]),
        recommendedIPv4: [
          { rank: 2, value: ['192.0.2.2'] },
          { rank: 1, value: ['192.0.2.1'] },
        ],
        recommendedCNAME: [{ rank: 1, value: 'cname.example.test.' }],
      });

    const [, name, verify] =
      /^\/v(?:9|10)\/projects\/test-project\/domains(?:\/([^/]+))?(\/verify)?$/.exec(
        url.pathname,
      ) ?? [];
    if (init.method === 'POST' && !name) {
      const { name: added, ...redirect } = JSON.parse(init.body);
      if (state.foreign.has(added))
        return failure(409, 'The domain is already assigned');
      const apexName = added.replace(/^www\./, '');
      const domain = {
        name: added,
        apexName,
        ...redirect,
        verified: !state.unproven.has(apexName),
        verification: [
          {
            type: 'TXT',
            domain: `_vercel.${apexName}`,
            value: `vc-domain-verify=${added}`,
          },
        ],
      };
      state.domains.set(added, domain);
      return answer(200, domain);
    }
    const domain = state.domains.get(name);
    if (!domain) return failure(404, 'Domain not found');
    if (init.method === 'DELETE') {
      state.domains.delete(name);
      return answer(200, {});
    }
    if (verify) {
      if (state.unproven.has(domain.apexName))
        return failure(400, 'No TXT record');
      domain.verified = true;
    }
    return answer(200, domain);
  };
  return state;
}
