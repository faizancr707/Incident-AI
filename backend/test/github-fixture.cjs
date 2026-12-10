// Isolate the external verification request while exercising the real HTTP handler.
const fetchUpstream = globalThis.fetch;
globalThis.fetch = (url, options) => {
  if (String(url) !== "https://api.github.com/repos/guide-test/checkout") return fetchUpstream(url, options);
  return Promise.resolve(Response.json({
    name: "checkout", full_name: "guide-test/checkout", private: false, default_branch: "trunk",
    description: "Test repository", html_url: "https://github.com/guide-test/checkout", language: "TypeScript", stargazers_count: 0
  }));
};
