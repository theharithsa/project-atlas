import assert from 'node:assert/strict';
import test from 'node:test';
import { githubStatus } from '../site/ui.js';
import { controls } from '../site/generated/controls.js';

test('static controls retain the hooks used by native forms, links and badges', () => {
  assert.match(controls.activity, /^<a\b[^>]*href="#ATLAS_ACTIVITY_HREF"/);
  assert.match(controls.share, /^<button\b[^>]*id="share-view"/);
  for (const template of [controls.developer, controls.saveOwners]) {
    assert.match(template, /^<button\b[^>]*type="submit"/);
  }
  for (const state of ['Done', 'In progress', 'Planned', 'Triage']) {
    const markup = githubStatus(state + ' <QA>');
    const label = state + ' &lt;QA&gt;';
    assert.ok(markup.includes('title="' + label + '"'));
    assert.ok(markup.includes('>' + label + '<'));
    assert.ok(!markup.includes('ATLAS_LABEL'));
  }
});
