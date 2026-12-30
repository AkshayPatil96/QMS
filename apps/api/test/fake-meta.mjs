const { Headers, Request, Response, URL } = globalThis;

/** Answers the requests for Meta's API from memory, so nothing leaves the computer. */
export function fakeMeta() {
  const real = globalThis.fetch;
  const state = {
    /** The messages Meta was asked to send, refused ones too. */
    received: [],
    /** What happens next, one entry for each message; then all are accepted. */
    next: [],
    restore: () => (globalThis.fetch = real),
  };
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.hostname !== 'graph.facebook.com') return real(input, init);
    const step = state.next.shift();
    if (step === 'down')
      throw new TypeError('fetch failed', {
        cause: Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }),
      });
    const authorized =
      new Headers(init.headers).get('authorization') === 'Bearer meta-token' &&
      url.pathname === '/v27.0/12345678/messages';
    const id = `wamid.${state.received.length}.${Date.now()}`;
    state.received.push({ id, ...JSON.parse(init.body) });
    if (step === 'lost') throw new TypeError('fetch failed');
    if (step === 'garbled') return new Response('<html>', { status: 502 });
    if (!authorized || step)
      return Response.json(
        { error: { code: step ?? 190, message: 'private details' } },
        { status: 400 },
      );
    return Response.json({ messages: [{ id }] });
  };
  return state;
}
