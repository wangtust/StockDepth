export function shouldUseSecureCookies() {
  return process.env.BASE_URL?.startsWith('https://') || false;
}
