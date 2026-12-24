/**
 * The one way adapters call a device's web address (its Pull URL).
 *
 * Whoever may add a device types that address, and OUR server opens it. Without a check it could
 * point at the server's own network (another service, the database, a cloud provider's
 * 169.254.169.254) instead of a device. So only public addresses are opened:
 *   - the address is checked when the device is saved (assertPublicUrl), for a clear message, and
 *   - again on every request, on the address the name really leads to at that moment (publicLookup);
 *   - redirects are not followed.
 * BIOMETRIC_PRIVATE_URLS=on allows private addresses, for a server that stands in the college's
 * own network next to its devices.
 */
import { BadRequestException } from '@nestjs/common';
import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';

const REFUSED =
  "The Pull URL must be the device's public address, not one inside the server's own network";
const MAX_REPLY_BYTES = 20 * 1024 * 1024;

const inside = new BlockList();
for (const [network, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  inside.addSubnet(network, bits, 'ipv4');
}
for (const [network, bits] of [
  ['::', 128],
  ['::1', 128],
  ['64:ff9b::', 96],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  inside.addSubnet(network, bits, 'ipv6');
}

/** Is this IP address on the server's own machine or network? */
export const isInsideAddress = (ip: string) => inside.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4');

const privateAllowed = () => process.env.BIOMETRIC_PRIVATE_URLS === 'on';

/** 400 for an address that isn't http(s), or that is plainly inside the server's network. */
export function assertPublicUrl(address: string): URL {
  const url = URL.canParse(address) ? new URL(address) : null;
  if (!url || !['http:', 'https:'].includes(url.protocol)) {
    throw new BadRequestException('The Pull URL must start with http:// or https://');
  }
  if (privateAllowed()) return url;
  const host = hostOf(url);
  // A name without a dot ("identity", "localhost") is only known inside the server's network.
  const insideName = !isIP(host) && (!host.includes('.') || host.endsWith('.localhost'));
  if (insideName || (isIP(host) && isInsideAddress(host))) throw new BadRequestException(REFUSED);
  return url;
}

/** The host name without the [ ] of an IPv6 address and without a closing dot. */
const hostOf = (url: URL) => url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');

/** Looks a name up, and refuses when it leads inside the server's network. */
const publicLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses: LookupAddress[]) => {
    if (error) return callback(error, '', 0);
    if (!privateAllowed() && addresses.some((a) => isInsideAddress(a.address))) {
      return callback(new Error(REFUSED), '', 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

export interface DeviceRequest {
  method: 'GET' | 'POST';
  headers: Record<string, string>;
  body?: string;
  timeoutMs: number;
}

/** Calls the device's address and gives the whole reply as text. */
export async function requestDevice(
  address: string,
  { method, headers, body, timeoutMs }: DeviceRequest,
): Promise<{ status: number; text: string }> {
  const url = assertPublicUrl(address);
  const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    const req = send(
      url,
      { method, headers, lookup: publicLookup, signal: AbortSignal.timeout(timeoutMs) },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_REPLY_BYTES) res.destroy(new Error('The reply is too large'));
          else chunks.push(chunk);
        });
        res.on('error', reject);
        res.on('end', () =>
          resolve({ status: res.statusCode ?? 0, text: Buffer.concat(chunks).toString('utf8') }),
        );
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}
