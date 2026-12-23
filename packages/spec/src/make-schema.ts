/** Regenerates layout-spec.v1.schema.json: `node packages/spec/src/make-schema.ts`. */
import { writeFileSync } from 'node:fs';

const ref = (n: string) => ({ $ref: `#/$defs/${n}` });
const str = { type: 'string' };
const bool = { type: 'boolean' };
const obj = (properties: object, required: string[] = [], extra: object = {}) =>
  ({ type: 'object', additionalProperties: false, properties, required, ...extra });
const oneOf = (...values: (string | number)[]) => ({ enum: values });

const regionBase = { id: ref('id'), box: ref('box'), style: ref('style') };
const region = (type: string, props: object, required: string[], extra: object = {}) =>
  obj({ ...regionBase, type: { const: type }, ...props }, ['id', 'type', 'box', ...required], extra);
const settingBase = {
  id: ref('id'),
  label: { type: 'string', minLength: 1 },
  appliesTo: { description: 'Region id or ids this setting controls.', oneOf: [str, { type: 'array', items: str, minItems: 1 }] },
};
const setting = (types: string[], props: object, required: string[] = []) =>
  obj({ ...settingBase, type: oneOf(...types), ...props }, ['id', 'type', 'label', 'default', ...required]);
const limits = { min: { type: 'number' }, max: { type: 'number' } };

const schema = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  $id: 'https://visual-forge.local/layout-spec.v1.schema.json',
  title: 'Power BI Visual Forge layout spec, version 1',
  ...obj({
    $schema: str,
    specVersion: { const: 1 },
    name: { type: 'string', minLength: 1, maxLength: 80 },
    description: str,
    rationale: { type: 'string', description: 'One line on why this layout fits. Used for proposals.' },
    canvas: obj({ width: { type: 'number', minimum: 50, maximum: 4000 }, height: { type: 'number', minimum: 50, maximum: 4000 } }, ['width', 'height']),
    fields: { type: 'array', items: ref('field'), minItems: 1, maxItems: 11, description: 'The wells of the visual.' },
    dataMapping: { ...oneOf('table', 'categorical'), description: 'How Power BI hands over the data. Leave it out: categorical with a hierarchy well, or else table.' },
    regions: { type: 'array', items: ref('region'), minItems: 1, maxItems: 60 },
    settings: { type: 'array', items: ref('setting'), maxItems: 60 },
  }, ['specVersion', 'name', 'canvas', 'fields', 'regions']),
  $defs: {
    id: { type: 'string', pattern: '^[A-Za-z][A-Za-z0-9_]{0,39}$' },
    themeColor: oneOf('accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'accent7', 'accent8', 'foreground', 'background', 'muted', 'good', 'bad'),
    literalColor: {
      description: 'A theme colour (preferred) or an explicit hex value.',
      oneOf: [{ type: 'string', pattern: '^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$' }, obj({ theme: ref('themeColor') }, ['theme'])],
    },
    settingRef: obj({ setting: str }, ['setting']),
    color: { anyOf: [ref('literalColor'), ref('settingRef')] },
    size: { anyOf: [{ type: 'number', minimum: 4, maximum: 200 }, ref('settingRef')] },
    box: {
      ...obj({ x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } }, ['x', 'y', 'w', 'h']),
      description: 'Fractions of the canvas, 0 to 1. Must stay inside the canvas.',
    },
    field: obj({
      id: ref('id'),
      displayName: { type: 'string', minLength: 1 },
      kind: oneOf('category', 'measure'),
      type: oneOf('date', 'text', 'number'),
      optional: bool,
      format: { type: 'string', description: 'Format string such as "0.0%" or "$#,0".' },
      accepts: { ...oneOf('one', 'many', 'hierarchy'), description: 'How many fields the well takes: one (default), many side by side, or a hierarchy of levels to drill through (category wells only).' },
      max: { type: 'integer', minimum: 2, maximum: 8, description: 'Most fields a "many" or "hierarchy" well takes.' },
      sample: {
        type: 'array', minItems: 1, maxItems: 8,
        description: 'Sample fields for the preview and the test report. Power BI shows the well\'s displayName, never these.',
        items: obj({ displayName: { type: 'string', minLength: 1 }, type: oneOf('date', 'text', 'number'), format: str }, ['displayName']),
      },
    }, ['id', 'displayName', 'kind', 'type'], { description: 'A well: a place in Power BI where fields are dropped. displayName is the well\'s name, such as "Category", "X axis" or "Measures".' }),
    style: obj({
      role: oneOf('title', 'subtitle', 'body', 'caption'),
      align: oneOf('left', 'center', 'right'),
      bold: bool,
      color: ref('color'),
      background: ref('color'),
      fontSize: ref('size'),
    }),
    channel: obj({
      field: str,
      aggregate: oneOf('sum', 'avg', 'min', 'max', 'none'),
      title: str,
      sort: oneOf('ascending', 'descending', 'value', '-value'),
      format: str,
    }, ['field']),
    interactions: obj({
      select: oneOf('point', 'none'),
      brush: obj({ axis: oneOf('x', 'y'), asFilter: bool }, ['axis']),
    }),
    chart: obj({
      mark: oneOf('bar', 'column', 'lollipop', 'line', 'area', 'point', 'arc'),
      encoding: obj({
        x: ref('channel'), y: ref('channel'), color: ref('channel'), size: ref('channel'), label: ref('channel'),
        tooltip: { oneOf: [ref('channel'), { type: 'array', items: ref('channel'), minItems: 1 }] },
      }),
      color: ref('color'),
      axes: bool,
      legend: bool,
      stack: bool,
      interactions: ref('interactions'),
    }, ['mark', 'encoding']),
    region: {
      type: 'object',
      required: ['type'],
      discriminator: { propertyName: 'type' },
      oneOf: [
        region('text', { text: str }, ['text']),
        region('kpi', {
          value: obj({ field: str, aggregate: oneOf('sum', 'avg', 'min', 'max', 'first', 'last') }, ['field', 'aggregate']),
          label: str,
        }, ['value']),
        region('shape', {
          shape: oneOf('rect', 'line', 'ellipse'),
          fill: ref('color'),
          stroke: ref('color'),
          strokeWidth: { type: 'number', minimum: 0, maximum: 40 },
          direction: oneOf('horizontal', 'vertical', 'down', 'up'),
        }, ['shape']),
        region('chart', {
          chart: ref('chart'),
          vegaLite: { type: 'object', description: 'Full Vega-Lite spec without data. Use field ids as field names.' },
          interactions: obj({ select: oneOf('point', 'none') }),
        }, [], { oneOf: [{ required: ['chart'] }, { required: ['vegaLite'] }] }),
        region('custom', {
          module: { type: 'string', pattern: '^regions/[A-Za-z0-9_-]+\\.ts$' },
          fields: { type: 'array', items: str },
          options: { type: 'object' },
        }, ['module']),
      ],
    },
    setting: {
      type: 'object',
      required: ['type'],
      discriminator: { propertyName: 'type' },
      oneOf: [
        setting(['toggle'], { default: bool }),
        setting(['color'], { default: ref('literalColor') }),
        setting(['fontSize'], { default: { type: 'number', minimum: 4, maximum: 200 }, ...limits }),
        setting(['number'], { default: { type: 'number' }, ...limits }),
        setting(['text'], { default: str }),
        setting(['choice'], {
          default: str,
          choices: { type: 'array', minItems: 2, items: obj({ value: str, label: str }, ['value', 'label']) },
        }, ['choices']),
      ],
    },
  },
};

writeFileSync(new URL('../layout-spec.v1.schema.json', import.meta.url), JSON.stringify(schema, null, 2) + '\n');
