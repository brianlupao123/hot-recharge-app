import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import ts from 'typescript';
import { createApp } from '../../src/app';

interface ExpressLayer {
  match(path: string): boolean;
  path?: string;
  handle: { stack?: ExpressLayer[] };
  route?: { methods: Record<string, boolean> };
}

function isRegistered(layers: ExpressLayer[], method: string, path: string): boolean {
  for (const layer of layers) {
    if (!layer.match(path)) continue;
    if (layer.route?.methods[method]) return true;
    if (layer.handle.stack && isRegistered(layer.handle.stack, method, path.slice(layer.path?.length ?? 0) || '/')) return true;
  }
  return false;
}

function mobileRequests(directory: string): [string, string][] {
  const requests: [string, string][] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) { requests.push(...mobileRequests(file)); continue; }
    if (!/\.tsx?$/.test(file)) continue;
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    function visit(node: ts.Node) {
      if (ts.isCallExpression(node) && node.arguments.length) {
        const name = node.expression.getText(source);
        const client = /^(api|authApi|publicApi)\.(get|post|put|patch|delete)$/.exec(name);
        const argument = node.arguments[0];
        const path = ts.isStringLiteralLike(argument) ? argument.text : ts.isTemplateExpression(argument)
          ? argument.head.text + argument.templateSpans.map(span => (span.expression.getText(source) === 'apiUrl' ? '' : 'fixture') + span.literal.text).join('')
          : undefined;
        if (client) {
          if (!path?.startsWith('/')) assert.fail('Unresolved mobile API path in ' + file);
          const prefix = { api: '/api/v3', authApi: '/api/auth', publicApi: '' }[client[1]];
          requests.push([client[2], prefix + path.split('?')[0]]);
        }
        if (name === 'fetch' && path?.startsWith('/api/')) {
          const method = /method:\s*['"](\w+)['"]/.exec(node.arguments[1]?.getText(source) ?? '')?.[1] ?? 'GET';
          requests.push([method.toLowerCase(), path.split('?')[0]]);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  return requests;
}

test('Every mobile HTTP endpoint matches a mounted module route and method', () => {
  const requests = mobileRequests(resolve(__dirname, '../../../mobile/src'));
  const routes: ExpressLayer[] = createApp()._router.stack;
  assert.ok(requests.length >= 13, 'Mobile API route discovery missed endpoints');
  for (const [method, path] of requests) assert.ok(isRegistered(routes, method, path), method.toUpperCase() + ' ' + path);
});
