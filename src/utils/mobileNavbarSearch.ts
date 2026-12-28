const DOC_MOBILE_SEARCH_PREFIXES = [
  '/docs',
  '/operator-docs',
  '/quickstart',
  '/hadron-docs',
  '/provider-kubernetes-docs',
  '/cluster-api-docs',
  '/cluster-api-fleet-docs',
] as const;

export function isDocsMobileSearchRoute(pathname: string): boolean {
  return DOC_MOBILE_SEARCH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
