/** Client IP resolution shared by rate limiting and audit logging. */
export function clientIp(request: Request): string {
  return (
    request.headers.get('x-real-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim().slice(0, 80) ||
    'unknown'
  );
}