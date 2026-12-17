import { expect, it } from 'vitest';
import { validateSpec } from '../src/validate.ts';
import { recipe, RECIPES } from '../../../tests/examples.ts';

it.each(RECIPES)('the spec in the %s guide is valid', name => {
  expect(validateSpec(recipe(name))).toEqual([]);
});
it('wants one category and one measure for a lollipop, and reads fields from expressions', () => {
  const spec = recipe('lollipop') as any;
  spec.regions[1].chart.encoding.y = { field: 'sales' };
  expect(validateSpec(spec).map(i => i.message).join()).toMatch(/lollipop chart needs a category/);
  const own = recipe('lollipop') as any;
  own.regions.length = 1;
  own.regions[0].text = 'x';
  own.regions.push({ id: 'c', type: 'chart', box: { x: 0, y: 0.2, w: 1, h: 0.8 }, vegaLite: { mark: 'bar', transform: [{ calculate: 'datum.sales * 2', as: 'twice' }], encoding: { x: { field: 'twice' }, y: { field: 'product' } } } });
  own.settings = [];
  expect(validateSpec(own)).toEqual([]);
});
