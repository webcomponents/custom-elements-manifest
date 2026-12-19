/**
 * @license
 * Copyright (c) 2022 The Polymer Project Authors. All rights reserved.
 * This code may only be used under the BSD style license found at http://polymer.github.io/LICENSE.txt
 * The complete set of authors may be found at http://polymer.github.io/AUTHORS.txt
 * The complete set of contributors may be found at http://polymer.github.io/CONTRIBUTORS.txt
 * Code distributed by Google as part of the polymer project is also
 * subject to an additional IP rights grant found at http://polymer.github.io/PATENTS.txt
 */

import {test} from 'uvu';
import * as assert from 'uvu/assert';
import {Validator} from 'jsonschema';
import * as fs from 'node:fs/promises';

const schema = JSON.parse(await fs.readFile('./schema.json', 'utf-8'));

/** Minimal valid manifest, used as the base for the fixtures below. */
function manifest(declarations: unknown[]) {
  return {
    schemaVersion: '2.1.0',
    modules: [
      {
        kind: 'javascript-module',
        path: 'my-element.js',
        declarations,
      },
    ],
  };
}

function classDeclaration(extra: Record<string, unknown> = {}) {
  return {
    kind: 'class',
    name: 'MyElement',
    ...extra,
  };
}

const customElementDeclaration = classDeclaration({
  customElement: true,
  tagName: 'my-element',
  attributes: [{name: 'foo'}],
});

function validate(instance: unknown) {
  return new Validator().validate(instance, schema);
}

test('example manifest is valid', async () => {
  const example = JSON.parse(
    await fs.readFile('./examples/simple-element.json', 'utf-8')
  );
  const result = validate(example);
  assert.is(result.errors.length, 0);
});

test('plain class declarations are valid', () => {
  const result = validate(manifest([classDeclaration()]));
  assert.is(result.errors.length, 0);
});

test('custom element declarations are valid', () => {
  const result = validate(manifest([customElementDeclaration]));
  assert.is(result.errors.length, 0);
});

test('declarations are discriminated by kind', () => {
  const result = validate(manifest([classDeclaration({kind: 'not-a-kind'})]));
  assert.ok(result.errors.length > 0);
});

test('custom element declarations require customElement: true', () => {
  // A class with custom-element features but no `customElement: true`
  // must not validate as a custom element.
  const result = validate(
    manifest([classDeclaration({tagName: 'my-element', attributes: []})])
  );
  assert.ok(result.errors.length > 0);
});

test('custom element class members are discriminated by attribute', () => {
  const fieldWithAttribute = {
    kind: 'field',
    name: 'foo',
    attribute: 'foo',
  };
  const fieldWithoutAttribute = {kind: 'field', name: 'bar'};
  const method = {kind: 'method', name: 'baz'};

  const valid = validate(
    manifest([
      classDeclaration({
        customElement: true,
        members: [fieldWithAttribute, fieldWithoutAttribute, method],
      }),
    ])
  );
  assert.is(valid.errors.length, 0);

  // `attribute` is not a valid property on methods.
  const invalidMethod = validate(
    manifest([
      classDeclaration({
        customElement: true,
        members: [{...method, attribute: 'baz'}],
      }),
    ])
  );
  assert.ok(invalidMethod.errors.length > 0);

  // Fields with an `attribute` must declare a string value.
  const invalidField = validate(
    manifest([
      classDeclaration({
        customElement: true,
        members: [{...fieldWithAttribute, attribute: 42}],
      }),
    ])
  );
  assert.ok(invalidField.errors.length > 0);
});

test('plain class members may not use custom element fields', () => {
  const result = validate(
    manifest([
      classDeclaration({
        members: [{kind: 'field', name: 'foo', attribute: 'foo'}],
      }),
    ])
  );
  assert.ok(result.errors.length > 0);
});

test('mixin declarations are discriminated from custom element mixins', () => {
  const mixin = {
    kind: 'mixin',
    name: 'MyMixin',
    parameters: [{name: 'superclass'}],
    return: {type: {text: 'string'}},
  };

  const validMixin = validate(manifest([mixin]));
  assert.is(validMixin.errors.length, 0);

  const customElementMixin = validate(
    manifest([{...mixin, customElement: true}])
  );
  assert.is(customElementMixin.errors.length, 0);

  // A mixin with a plain class feature but no `customElement: true`
  // must not validate.
  const invalidMixin = validate(manifest([{...mixin, tagName: 'my-mixin'}]));
  assert.ok(invalidMixin.errors.length > 0);
});

test.run();
