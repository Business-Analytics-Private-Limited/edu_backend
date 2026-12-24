import { BadRequestException, Injectable } from '@nestjs/common';
import type { BiometricAdapter } from './biometric-adapter.interface';
import { JsonRestAdapter } from './json-rest.adapter';
import { SoapWebApiAdapter } from './soap-webapi.adapter';

@Injectable()
export class BiometricAdapterRegistry {
  private readonly adapters: Map<string, BiometricAdapter>;

  constructor(soap: SoapWebApiAdapter, jsonRest: JsonRestAdapter) {
    this.adapters = new Map<string, BiometricAdapter>([
      [soap.protocol, soap],
      [jsonRest.protocol, jsonRest],
    ]);
  }

  get(protocol: string): BiometricAdapter {
    const adapter = this.adapters.get(protocol);
    if (!adapter) {
      throw new BadRequestException(
        `No pull adapter registered for protocol "${protocol}". Supported: ${[...this.adapters.keys()].join(', ')}`,
      );
    }
    return adapter;
  }

  supportedPullProtocols(): string[] {
    return [...this.adapters.keys()];
  }
}
