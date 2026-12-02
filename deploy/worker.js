/**
 * Static asset worker for the built site. The site is pre-rendered HTML and JSON,
 * so the worker only has to hand requests to the asset binding.
 */
export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);

    // Serve /p/jupiter as /p/jupiter.html, matching the local server.
    if (response.status === 404) {
      const url = new URL(request.url);
      if (!url.pathname.includes(".")) {
        const candidate = url.pathname.endsWith("/") ? `${url.pathname}index.html` : `${url.pathname}.html`;
        const retry = await env.ASSETS.fetch(new URL(candidate, url).toString());
        if (retry.status !== 404) return retry;
      }
    }

    return response;
  },
};
