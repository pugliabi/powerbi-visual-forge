import type { Issue } from '@visual-forge/spec';
import { parse, type AnyNode, type Node } from 'acorn';
import { ancestor } from 'acorn-walk';
import { transform } from 'esbuild';

const GLOBALS = new Set([
  'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'Request', 'Worker', 'SharedWorker', 'importScripts', 'navigator',
  'eval', 'Function', 'require', 'process', 'window', 'self', 'globalThis', 'top', 'parent', 'frames', 'opener', 'location', 'history',
  'document', 'localStorage', 'sessionStorage', 'indexedDB', 'caches', 'postMessage', 'open', 'Image', 'Audio',
]);
const MEMBERS = new Set([
  'constructor', '__proto__', 'ownerDocument', 'defaultView', 'parentElement', 'parentNode', 'offsetParent', 'getRootNode', 'closest', 'contentWindow',
  'innerHTML', 'outerHTML', 'insertAdjacentHTML', 'html', 'sendBeacon', 'src', 'srcdoc', 'href',
]);
const D3_LOADERS = new Set(['json', 'csv', 'tsv', 'dsv', 'text', 'xml', 'svg', 'image', 'blob', 'buffer']);
const URL_ATTRS = new Set(['href', 'xlink:href', 'src', 'srcdoc', 'action', 'formaction']);
const ELEMENTS = new Set(['script', 'iframe', 'object', 'embed', 'link', 'img', 'image', 'foreignobject', 'use', 'form', 'video', 'audio']);
const ALLOWED_IMPORTS = new Set(['d3']);

/**
 * Gate 5. Region modules may use D3 and the context, nothing else.
 * This catches mistakes and obvious misuse. The sandboxed frame and Power BI's own sandbox are what contain the code.
 */
export async function lintRegion(path: string, source: string): Promise<Issue[]> {
  const issues: Issue[] = [];
  let ast: Node;
  try {
    const { code } = await transform(source, { loader: 'ts', target: 'es2022', sourcemap: false, logLevel: 'silent' });
    ast = parse(code, { ecmaVersion: 2022, sourceType: 'module' });
  } catch (e) {
    return [{ gate: 'lint', path, message: `does not parse: ${(e as Error).message.split('\n').slice(0, 3).join(' ')}` }];
  }
  const add = (message: string) => { if (!issues.some(i => i.message === message)) issues.push({ gate: 'lint', path, message }); };
  const declared = new Set<string>();
  const d3Names = new Set<string>();
  let exportsRender = false;
  const literal = (n: AnyNode | null | undefined) =>
    n?.type === 'Literal' && typeof n.value === 'string' ? n.value
      : n?.type === 'TemplateLiteral' && !n.expressions.length ? n.quasis[0]!.value.cooked ?? undefined : undefined;
  const isD3 = (n: AnyNode) => n.type === 'Identifier' && d3Names.has(n.name);

  ancestor(ast, {
    ImportDeclaration(n) {
      const from = String(n.source.value);
      if (!ALLOWED_IMPORTS.has(from)) add(`imports "${from}". Only "d3" and types from "@visual-forge/kernel" are allowed`);
      for (const s of n.specifiers) {
        if (s.type === 'ImportSpecifier') {
          const name = s.imported.type === 'Identifier' ? s.imported.name : String(s.imported.value);
          if (from === 'd3' && D3_LOADERS.has(name)) add(`uses d3.${name}, which loads from the network`);
          declared.add(s.local.name);
        } else if (from === 'd3') d3Names.add(s.local.name);
      }
    },
    ImportExpression() { add('uses a dynamic import'); },
    MetaProperty() { add('uses import.meta'); },
    ExportNamedDeclaration(n) {
      const d = n.declaration;
      if (d?.type === 'FunctionDeclaration' && d.id.name === 'render') exportsRender = true;
      if (d?.type === 'VariableDeclaration' && d.declarations.some(v => v.id.type === 'Identifier' && v.id.name === 'render')) exportsRender = true;
      if (n.specifiers.some(s => s.exported.type === 'Identifier' && s.exported.name === 'render')) exportsRender = true;
      if (n.source) add('re-exports another module');
    },
    ExportAllDeclaration() { add('re-exports another module'); },
    Function(n) { if (n.id) declared.add(n.id.name); for (const p of n.params) names(p, declared); },
    VariableDeclarator(n) { names(n.id, declared); },
  });

  ancestor(ast, {
    Identifier(n) { if (GLOBALS.has(n.name) && !declared.has(n.name)) add(`uses "${n.name}", which is outside the region`); },
    MemberExpression(n) {
      const name = n.computed ? literal(n.property as AnyNode) : n.property.type === 'Identifier' ? n.property.name : undefined;
      if (name && MEMBERS.has(name)) add(`uses ".${name}", which can reach outside the region or load content`);
      if (name && D3_LOADERS.has(name) && isD3(n.object as AnyNode)) add(`uses d3.${name}, which loads from the network`);
      if (n.computed && n.property.type === 'BinaryExpression' && [n.property.left, n.property.right].some(x => literal(x as AnyNode) !== undefined)) {
        add('builds a property name from strings');
      }
    },
    CallExpression(n) {
      const callee = n.callee;
      const method = callee.type === 'MemberExpression' && callee.property.type === 'Identifier' ? callee.property.name : callee.type === 'Identifier' ? callee.name : '';
      const first = literal(n.arguments[0] as AnyNode);
      if (first === undefined) {
        if (['setTimeout', 'setInterval'].includes(method) && n.arguments[0]?.type === 'BinaryExpression') add(`passes text to ${method}`);
        return;
      }
      if (['setTimeout', 'setInterval'].includes(method)) add(`passes text to ${method}`);
      if (['attr', 'setAttribute', 'setAttributeNS', 'property'].includes(method) && (URL_ATTRS.has(first.toLowerCase()) || /^on/i.test(first))) add(`sets the "${first}" attribute`);
      if (['append', 'insert', 'create'].includes(method) && ELEMENTS.has(first.replace(/^.*:/, '').toLowerCase())) add(`creates a <${first}> element`);
      if (['select', 'selectAll'].includes(method) && (callee.type === 'Identifier' || (callee.type === 'MemberExpression' && isD3(callee.object as AnyNode)))) {
        add(`selects "${first}" from the whole page. Start from the element passed to render`);
      }
    },
    Literal(n) { if (typeof n.value === 'string' && /^\s*(https?:|\/\/\w|javascript:|data:text\/html)/i.test(n.value) && !n.value.startsWith('http://www.w3.org/')) add(`contains the address "${n.value.slice(0, 60)}"`); },
    TemplateElement(n) { if (/url\(\s*['"]?https?:/i.test(n.value.raw) || /^\s*https?:/i.test(n.value.raw)) add('contains a web address'); },
  });
  if (!exportsRender) add('does not export a function named "render"');
  return issues;
}

function names(p: AnyNode, out: Set<string>): void {
  if (p.type === 'Identifier') out.add(p.name);
  else if (p.type === 'ObjectPattern') for (const q of p.properties) names(q.type === 'RestElement' ? q.argument : (q.value as AnyNode), out);
  else if (p.type === 'ArrayPattern') for (const q of p.elements) { if (q) names(q, out); }
  else if (p.type === 'AssignmentPattern') names(p.left, out);
  else if (p.type === 'RestElement') names(p.argument, out);
}
