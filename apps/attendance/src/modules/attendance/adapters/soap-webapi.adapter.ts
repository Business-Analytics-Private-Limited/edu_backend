/**
 * SOAP/XML Biometric Adapter (eSSL / SmartOffice / ADMS WEBAPIService.asmx `GetTransactionsLog`).
 * Supports SOAP 1.1 (default) & SOAP 1.2, configurable XML namespace/method/timezone via adapterConfig.
 */
import { Injectable } from '@nestjs/common';
import {
  parseDeviceTimestamp,
  type BiometricAdapter,
  type BiometricPullResult,
  type BiometricPunchPayload,
  type PullDeviceConfig,
} from './biometric-adapter.interface';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

@Injectable()
export class SoapWebApiAdapter implements BiometricAdapter {
  readonly protocol = 'SOAP_XML';

  async pullLogs(
    device: PullDeviceConfig,
    fromDate: string,
    toDate: string,
  ): Promise<BiometricPullResult> {
    const started = Date.now();
    const cfg = (device.adapterConfig ?? {}) as Record<string, unknown>;
    const namespace = String(cfg.namespace ?? 'http://tempuri.org/');
    const method = String(cfg.soapMethod ?? 'GetTransactionsLog');
    const soapVersion = String(cfg.soapVersion ?? '1.1');
    const tzOffset = String(cfg.tzOffset ?? '+05:30');
    const timeoutMs = Number(cfg.timeoutMs ?? 60_000);

    const from = `${fromDate} 00:00:00`;
    const to = `${toDate} 23:59:59`;

    const envelopeNs =
      soapVersion === '1.2'
        ? 'http://www.w3.org/2003/05/soap-envelope'
        : 'http://schemas.xmlsoap.org/soap/envelope/';

    const xmlBody = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="${envelopeNs}">
  <soap:Body>
    <${method} xmlns="${escapeXml(namespace)}">
      <FromDateTime>${escapeXml(from)}</FromDateTime>
      <ToDateTime>${escapeXml(to)}</ToDateTime>
      <SerialNumber>${escapeXml(device.serialNo)}</SerialNumber>
      <UserName>${escapeXml(device.apiUsername ?? '')}</UserName>
      <UserPassword>${escapeXml(device.apiPassword ?? '')}</UserPassword>
      <strDataList></strDataList>
    </${method}>
  </soap:Body>
</soap:Envelope>`;

    const headers: Record<string, string> =
      soapVersion === '1.2'
        ? { 'Content-Type': 'application/soap+xml; charset=utf-8' }
        : {
            'Content-Type': 'text/xml; charset=utf-8',
            SOAPAction: `"${namespace.replace(/\/$/, '')}/${method}"`,
          };

    try {
      const res = await fetch(device.pullUrl, {
        method: 'POST',
        headers,
        body: xmlBody,
        signal: AbortSignal.timeout(timeoutMs),
      });
      const raw = await res.text();
      return this.parseSoapResponse(res.status, raw, Date.now() - started, tzOffset, method);
    } catch (error) {
      return {
        ok: false,
        httpStatus: 0,
        durationMs: Date.now() - started,
        message: error instanceof Error ? error.message.slice(0, 250) : 'Network error',
        punches: [],
      };
    }
  }

  /** Exposed for unit testing with sample SOAP XML responses. */
  parseSoapResponse(
    httpStatus: number,
    rawXml: string,
    durationMs = 0,
    tzOffset = '+05:30',
    method = 'GetTransactionsLog',
  ): BiometricPullResult {
    const resultRe = new RegExp(`<${method}Result[^>]*>([\\s\\S]*?)</${method}Result>`, 'i');
    const dataRe = /<strDataList[^>]*>([\s\S]*?)<\/strDataList>/i;
    const hasReply = rawXml.includes(`${method}Response`);

    const resultMatch = rawXml.match(resultRe);
    const apiMessage = resultMatch ? decodeXmlEntities(resultMatch[1]).trim() : '';

    // WEBAPIService returns HTTP 200 even when its internal DB is down, with an error string
    // instead of "Logs Count:N" or empty string.
    const ok =
      httpStatus === 200 &&
      hasReply &&
      (apiMessage === '' || /^Logs Count:/i.test(apiMessage));

    const punches: BiometricPunchPayload[] = [];
    const dataMatch = rawXml.match(dataRe);
    if (dataMatch) {
      const text = decodeXmlEntities(dataMatch[1]).trim();
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const parts = trimmed.split('\t');
        if (parts.length < 2) continue;
        const deviceUserId = parts[0].trim();
        const punchedAt = parseDeviceTimestamp(parts[1], tzOffset);
        if (!deviceUserId || !punchedAt) continue;
        punches.push({ deviceUserId, punchedAt });
      }
    }

    const message = apiMessage || (hasReply ? 'No logs for this date' : 'Invalid SOAP response');
    return { ok, httpStatus, durationMs, message: message.slice(0, 250), punches };
  }
}
