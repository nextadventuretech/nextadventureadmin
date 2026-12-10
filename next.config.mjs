const nextConfig = {
  // Keep loopback redirects on the host that owns the browser session cookie.
  skipMiddlewareUrlNormalize: true,
  async redirects() {
    return [
      { source: "/admin", destination: "/login", permanent: false },
      { source: "/admin/login", destination: "/login", permanent: false },
      { source: "/admin/accounts", destination: "/accounts", permanent: false },
      { source: "/staff", destination: "/login", permanent: false },
    ];
  },
};

export default nextConfig;
