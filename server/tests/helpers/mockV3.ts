import axios, { AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { HotRechargeV3Adapter } from '../../src/infrastructure/hot-v3/hotRechargeV3Adapter';

export const sampleProduct = {
  productId: 100, name: 'Universal USD', accountTypeId: 3,
  metaData: { Network: 'AllNetworks,Econet,NetOne,Telecel', MinimumRecharge: '0.1', MaxRecharge: '300' }
};

export function tokenUntil(milliseconds: number) {
  return 'stub.' + Buffer.from(JSON.stringify({ exp: milliseconds / 1000 })).toString('base64url') + '.stub';
}

export function mockV3(handler: (config: InternalAxiosRequestConfig) => unknown | Promise<unknown>, now?: () => number) {
  const log: InternalAxiosRequestConfig[] = [];
  const transport = axios.create({
    async adapter(config) {
      log.push(config);
      return { status: 200, statusText: 'OK', config, headers: new AxiosHeaders(), data: await handler(config) };
    }
  });
  const gateway = new HotRechargeV3Adapter({ baseUrl: 'https://example.test/api/v3/', accessCode: 'stub',
    password: 'stub', apiToken: undefined }, transport, now);
  return { gateway, log };
}
