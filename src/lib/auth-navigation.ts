export function getAuthDestination() {
  const { origin, search } = window.location;
  const callback = new URLSearchParams(search).get('callbackUrl');

  if (callback) {
    try {
      const url = new URL(callback, origin);
      if (url.origin === origin && !url.pathname.startsWith('//') && !/^\/(login|signup)\/?$/.test(url.pathname)) {
        return `${url.pathname}${url.search}${url.hash}`;
      }
    } catch {
      // Use the dashboard for an invalid destination.
    }
  }

  return '/dashboard';
}

export function authPageUrl(page: '/login' | '/signup', destination: string) {
  return `${page}?${new URLSearchParams({ callbackUrl: destination })}`;
}
