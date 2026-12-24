import { isIPv4, isIPv6 } from 'net';

const PLACEHOLDER = '[IP]';
// Candidates only; net.isIPv4/isIPv6 decide, so timestamps like 11:45:06 stay untouched
const IPV6_CANDIDATE = /[0-9a-f]*:[0-9a-f:.]*[0-9a-f:]/gi;
const IPV4_CANDIDATE = /(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?!\d|\.\d)/g;

/**
 * Replaces every IPv4 and IPv6 address in a log line with a placeholder.
 * Loopback addresses stay readable, they never identify a visitor.
 *
 * @param {string} text
 * @returns {string}
 */
export function redactIps(text) {
  return String(text)
    .replace(IPV6_CANDIDATE, match => {
      // "ip:2001:db8::1": the leading colon belongs to the text, not to the address
      const lead = /^:(?!:)/.test(match) ? ':' : '';
      const address = match.slice(lead.length);
      return isIPv6(address) && address !== '::1' && address !== '::' ? lead + PLACEHOLDER : match;
    })
    .replace(IPV4_CANDIDATE, match => (isIPv4(match) && !match.startsWith('127.') ? PLACEHOLDER : match));
}
