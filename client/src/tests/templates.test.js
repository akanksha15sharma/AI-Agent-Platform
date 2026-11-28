import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agentTemplates, filterTemplates, getTemplate, templateToAgent, templateCreationPath } from '../features/templates/templateCatalog.js';

test('catalog has stable unique IDs and covers all six categories', () => {
  assert.equal(agentTemplates.length, 12);
  assert.equal(new Set(agentTemplates.map((template) => template.id)).size, agentTemplates.length);
  assert.deepEqual([...new Set(agentTemplates.map((template) => template.category))].sort(), ['data', 'engineering', 'marketing', 'productivity', 'research', 'support']);
  for (const template of agentTemplates) {
    assert.ok(template.description && template.instructions && template.samplePrompts.length && template.tags.length);
    assert.equal(getTemplate(template.id), template);
  }
});

test('search handles case, whitespace, multiple terms, and tags', () => {
  assert.equal(filterTemplates('  ').length, agentTemplates.length);
  assert.deepEqual(filterTemplates(' SQL QUERY ').map((template) => template.id), ['sql-helper']);
  assert.deepEqual(filterTemplates('support triage').map((template) => template.id), ['support-triage']);
  assert.ok(filterTemplates('action items').some((template) => template.id === 'meeting-notes'));
  assert.ok(filterTemplates('qualitative').some((template) => template.id === 'interview-researcher'));
});

test('search and category constraints combine and return real empty results', () => {
  assert.equal(filterTemplates('', 'marketing').length, 2);
  assert.deepEqual(filterTemplates('SQL', 'marketing'), []);
  assert.deepEqual(filterTemplates('not-a-real-template-search'), []);
  assert.equal(filterTemplates('code', 'engineering')[0].id, 'code-reviewer');
  // Instructions are preview content, not unexpected hidden search matches.
  assert.deepEqual(filterTemplates('authentication codes'), []);
});

test('template prefills are independent editable drafts without IDs or ownership', () => {
  const template = getTemplate('project-planner');
  const first = templateToAgent(template), second = templateToAgent(template);
  assert.notEqual(first, second);
  assert.equal(first.status, 'draft');
  assert.deepEqual(Object.keys(first).sort(), ['category', 'description', 'instructions', 'name', 'status']);
  first.name = 'My personal planner'; first.instructions = 'My custom instructions'; first.status = 'active';
  assert.equal(second.name, template.name);
  assert.equal(second.instructions, template.instructions);
  assert.equal(second.status, 'draft');
});

test('catalog and nested lists cannot be mutated by a consumer', () => {
  assert.throws(() => { agentTemplates[0].name = 'Changed'; }, TypeError);
  assert.throws(() => agentTemplates[0].tags.push('Changed'), TypeError);
  assert.throws(() => agentTemplates[0].samplePrompts.push('Changed'), TypeError);
});

test('creation URLs preserve template IDs across reloads and encode query values', () => {
  for (const template of agentTemplates) {
    const url = new URL(templateCreationPath(template.id), 'http://localhost:5174');
    assert.equal(url.pathname, '/agents/new');
    assert.equal(getTemplate(url.searchParams.get('template')), template);
  }
  const encoded = new URL(templateCreationPath('a&b?#'), 'http://localhost:5174');
  assert.equal(encoded.searchParams.get('template'), 'a&b?#');
  assert.equal(encoded.hash, '');
});

test('unknown template IDs never resolve to a fallback template', () => {
  for (const id of [null, undefined, '', 'missing', '__proto__', 'constructor']) assert.equal(getTemplate(id), undefined);
});
