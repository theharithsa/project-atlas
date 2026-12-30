import { e, external, icon, url, selectPicker } from './ui.js';
import { activeIssue, bucket, compare } from './model.js';
import { isBuild, outcome, duration } from './build-model.js';

const pre = /^(pre[-_ ]?prod(uction)?|staging|uat|qa|test)$/i;
const projectUrl = (repo) => 'https://github.com/' + repo;
const link = (href, name) => external(href, e(name) + ' ' + icon('external', 14), 'text-link');
const when = (value) =>
  value
    ? new Date(value).toLocaleString('en-GB', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'short',
      }) + ' IST'
    : 'Time unavailable';
const deployment = (d) =>
  '<div class="env-item"><b>' +
  e(d.name) +
  '</b><span>' +
  e(d.state || 'Status unavailable') +
  '</span><small>' +
  e(d.sha || d.ref) +
  ' · ' +
  when(d.at) +
  '</small></div>';

export function stages(products, repo, release, flow) {
  const base = projectUrl(repo);
  const items = new Map();
  for (const p of products)
    for (const i of p.items) {
      if (i.repo.toLowerCase() !== repo.toLowerCase() || i.archived || i.state !== 'OPEN' || i.rollup) continue;
      const key = i.kind + i.number;
      if (!items.has(key) || bucket(i) !== 'backlog') items.set(key, i);
    }
  const open = [...items.values()];
  const issues = open.filter(activeIssue);
  const states = [
    [
      'ideas',
      'Idea',
      'idea',
      'Capture the problem and the outcome you want. Triage open issues that still need a plan.',
    ],
    [
      'plan',
      'Plan',
      'calendar',
      'Agree on scope and acceptance checks. Assign the work to a sprint or delivery milestone.',
    ],
    [
      'code',
      'Develop',
      'code',
      'Implement the scoped change on a short-lived branch. Add tests and update the affected skills.',
    ],
    [
      'review',
      'Review',
      'pull',
      'Link the pull request to its issue. Review changes and address feedback before merging.',
    ],
  ];
  const lists = states.map(() => []);
  const verify = [];
  for (const i of open) {
    const status = i.status || '';
    if (i.kind === 'Issue' && /pre.?prod|staging|\buat\b/i.test(status)) {
      verify.push(i);
      continue;
    }
    const index =
      i.kind === 'PullRequest' || /review/i.test(status)
        ? 3
        : /progress|develop|building|doing/i.test(status)
          ? 2
          : /planned|ready|scheduled/i.test(status) || ['milestone', 'sprint'].includes(bucket(i))
            ? 1
            : 0;
    lists[index].push(i);
  }
  const nodes = states.map(([key, label, glyph, guide], i) => ({
    key,
    label,
    glyph,
    guide,
    items: lists[i],
    value: lists[i].length + (i === 3 ? ' in review' : lists[i].length === 1 ? ' issue' : ' issues'),
    tone: i < 2 ? 'blue' : 'purple',
  }));
  const checks = flow?.recent?.filter(isBuild);
  const latest = checks?.[0];
  const workflows = flow?.workflows?.filter(isBuild) || [];
  nodes.push({
    key: 'ci',
    label: 'Build & test',
    glyph: 'hammer',
    guide:
      'Run the repository’s automated checks. Inspect the latest build and open its jobs for failures or slow steps.',
    value: latest
      ? latest.result
      : workflows.length
        ? workflows.length + (workflows.length === 1 ? ' workflow' : ' workflows')
        : checks
          ? 'No recent build'
          : 'Not observed',
    tone: latest && outcome(latest) === 'failed' ? 'red' : 'purple',
    runs: checks,
    workflows,
  });
  const env = flow?.environments || [];
  const preEnv = env.filter((d) => !d.production && pre.test(d.name));
  const staging = flow?.active?.find((b) => pre.test(b)) || preEnv[0]?.name;
  const tests = flow?.workflows?.filter((w) => /pre[-_ ]?prod|staging|\buat\b/i.test(w.name)) || [];
  if (staging || tests.length || verify.length || flow?.profile?.some((s) => s.key === 'pre'))
    nodes.push({
      key: 'pre',
      label: 'Pre-prod',
      glyph: 'flask',
      value: verify.length
        ? verify.length + ' to verify'
        : preEnv[0]?.state || staging || (tests.length ? 'Workflow found' : 'Defined step'),
      tone: 'orange',
      items: verify,
      guide:
        'Validate the candidate in a separate environment. A branch or workflow shows the route. Check deployment evidence before promoting it.',
      deployments: preEnv,
      workflows: tests,
      branch: staging,
    });
  nodes.push({
    key: 'merge',
    label: 'Integrate',
    glyph: 'merge',
    value: flow?.branch || 'Default branch',
    tone: 'blue',
    guide:
      'Merge reviewed changes through the repository’s branch rules. Confirm checks on the resulting revision.',
    detail: flow?.branch
      ? (flow.protected ? 'Protected default branch · ' : 'Default branch · ') + flow.branch
      : 'Default branch details unavailable.',
    source: base + '/branches',
    action: 'Inspect branches',
  });
  const mobile = /\b(ios|android|testflight|play store|app store)\b/i.test(
    [repo, ...(flow?.workflows || []).map((w) => w.name)].join(' ').replace(/[_-]/g, ' '),
  );
  if (mobile || flow?.profile?.some((s) => s.key === 'store'))
    nodes.push({
      key: 'store',
      label: 'Distribution',
      glyph: 'devices',
      value: 'Store gate',
      tone: 'orange',
      guide:
        'Prepare a signed build, test on devices and confirm distribution and store review with the release owner.',
      detail: 'Suggested mobile gate inferred from repository or workflow names. Store approval is outside GitHub.',
    });
  nodes.push({
    key: 'release',
    label: 'Release',
    glyph: 'box',
    value: release?.tagName || 'No tag shown',
    tone: 'orange',
    guide:
      'Publish the version and release notes for the checked revision. Compare the release with the intended rollout.',
    detail: release
      ? release.tagName + (release.classification === 'prerelease' ? ' · Pre-release' : ' · Stable') + ' · ' + when(release.publishedAt)
      : 'No public release is visible for this repository.',
    source: release?.url || base + '/releases',
    action: 'View releases',
  });
  const prod = env.filter((d) => !pre.test(d.name) && (d.production || /^(prod|production)$/i.test(d.name)));
  nodes.push({
    key: 'prod',
    label: 'Production',
    glyph: 'rocket',
    value: prod[0]?.state || 'Unverified',
    tone: prod[0]?.state === 'failure' ? 'red' : 'blue',
    deployments: prod,
    guide:
      'Confirm the rollout, check the live product and record recovery steps. A deployment result alone cannot verify runtime health.',
    detail: !flow?.environments
      ? 'Public deployment history unavailable.'
      : !prod.length
        ? 'No production status found in recent public deployments. Check the delivery owner or hosting provider.'
        : 'Latest GitHub deployment status per production environment.',
    workflows: flow?.workflows?.filter((w) => /deploy|publish|release/i.test(w.name)) || [],
    source: base + '/deployments',
    action: 'GitHub deployments',
  });
  if (flow?.profile) {
    const optional = {
      approve: ['Approval', 'check'],
      deploy: ['Deploy', 'layers'],
      monitor: ['Monitor', 'insights'],
      rollback: ['Recovery', 'rotate'],
    };
    const arranged = flow.profile.map(({ key, guide }) => {
      const node = nodes.find((n) => n.key === key);
      if (node) return { ...node, guide };
      const [label, glyph] = optional[key];
      return { key, label, glyph, guide, value: 'Defined step', tone: 'purple' };
    });
    if (verify.length && !arranged.some((n) => n.key === 'pre')) {
      const preStage = nodes.find((n) => n.key === 'pre');
      arranged.splice(
        arranged.findIndex((n) => n.key === 'prod'),
        0,
        preStage,
      );
    }
    return { nodes: arranged, count: issues.length };
  }
  return { nodes, count: issues.length };
}

function inspector(node, repo, r) {
  const base = projectUrl(repo);
  const items = node.items
    ?.map(
      (i) =>
        '<li>' +
        link(i.url, '#' + i.number + ' ' + i.title) +
        '<small>' +
        e([i.kind === 'PullRequest' ? 'PR' : 'Issue', i.status, i.milestoneTitle].filter(Boolean).join(' · ')) +
        '</small></li>',
    )
    .join('');
  const builds = node.runs
    ?.slice(0, 6)
    .map(
      (run) =>
        '<li>' +
        link(base + '/actions/runs/' + run.id, run.name + ' #' + run.number) +
        '<small>' +
        e(run.result) +
        ' · ' +
        duration(run.seconds) +
        ' · ' +
        e(run.branch) +
        '</small></li>',
    )
    .join('');
  const workflows = node.workflows
    ?.map(
      (w) =>
        '<li>' +
        link(base + '/actions?query=' + encodeURIComponent('workflow:"' + w.name + '"'), w.name) +
        '<small>' +
        e(w.file) +
        '</small></li>',
    )
    .join('');
  return (
    '<aside class="stage-inspector" tabindex="-1" aria-live="polite"><div class="stage-head">' +
    icon(node.glyph, 23) +
    '<h3>' +
    e(node.label) +
    '</h3></div><p>' +
    e(node.guide) +
    '</p>' +
    (node.detail ? '<p>' + e(node.detail) + '</p>' : '') +
    (node.deployments || []).map(deployment).join('') +
    (node.branch ? '<small>Detected · ' + e(node.branch) + '</small>' : '') +
    (node.key === 'ci'
      ? '<a class="text-link" href="' +
        e(url('builds', r.product, { repo })) +
        '">Explore builds ' +
        icon('arrow', 16) +
        '</a>'
      : '') +
    (node.source ? link(node.source, node.action) : '') +
    (node.items
      ? '<h4>Board items · ' +
        node.items.length +
        '</h4>' +
        (items ? '<ul>' + items + '</ul>' : '<p>No matching work on the selected boards.</p>')
      : '') +
    (builds ? '<h4>Recent checks</h4><ul>' + builds + '</ul>' : '') +
    (workflows ? '<h4>Related workflows</h4><ul>' + workflows + '</ul>' : '') +
    '</aside>'
  );
}

// Connect both rows in stage order. The second row runs right to left.
function map(nodes, active, r, repo) {
  const cols = Math.ceil(nodes.length / 2);
  const slot = (i) => (i < cols ? i : 2 * cols - i - 1);
  const points = nodes.map((_, i) => [(100 * (slot(i) + 0.5)) / cols, i < cols ? 25 : 75]);
  const path = points
    .map(([x, y], i) =>
      i === cols ? 'C ' + (x + 10) + ' 25 ' + (x + 10) + ' 75 ' + x + ' 75' : (i ? 'L' : 'M') + x + ' ' + y,
    )
    .join(' ');
  return (
    '<div class="stage-map" style="--cols:' +
    cols +
    '"><svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="' +
    path +
    '"/><path class="route-pulse" d="' +
    path +
    '"/></svg>' +
    nodes
      .map(
        (node, i) =>
          '<a id="stage-' +
          node.key +
          '" class="stage-node ' +
          node.tone +
          '" style="--col:' +
          (slot(i) + 1) +
          ';--row:' +
          (i < cols ? 1 : 2) +
          '" href="' +
          e(url('sdlc', r.product, { repo, stage: node.key })) +
          '"' +
          (node === active ? ' aria-current="step"' : '') +
          '><span class="stage-orb">' +
          icon(node.glyph, 25) +
          '</span><span class="stage-label"><small>' +
          String(i + 1).padStart(2, '0') +
          '</small> ' +
          e(node.label) +
          '</span><span class="stage-value">' +
          e(node.value) +
          '</span>' +
          (i === nodes.length - 1
            ? ''
            : '<span aria-hidden="true" class="flow-arrow ' +
              (i === cols - 1 ? 'turn' : i >= cols ? 'back' : '') +
              '">' +
              icon('right', 15) +
              '</span>') +
          '</a>',
      )
      .join('') +
    '</div>'
  );
}

export function flowPage(data, products, r, repos, repo, flow, loading) {
  const record = data.repositories[repo];
  const latest = record?.releases?.[0] || record?.published;
  const { nodes, count } = stages(products, repo, latest, flow);
  if (!latest && !record?.releases) {
    const releaseNode = nodes.find(node => node.key === 'release');
    if (releaseNode) {
      releaseNode.value = 'Unavailable';
      releaseNode.detail = 'Release data is temporarily unavailable.';
    }
  }
  const selected = nodes.find((n) => n.key === r.q.get('stage')) || nodes.find((n) => n.key === 'ci');
  const base = projectUrl(repo);
  const picker = selectPicker(
    'flow-repo',
    'Repository',
    repos.map((s) => [s, s]).sort((a, b) => compare(a[0], b[0])),
    repo,
    { leading: 'repo' },
  );
  const action =
    '<a class="text-link" href="' +
    e(url('builds', r.product, { repo })) +
    '">View builds ' +
    icon('arrow', 16) +
    '</a>';
  const badges = [
    count + (count === 1 ? ' open issue' : ' open issues'),
    flow?.branch ? 'Default · ' + flow.branch : '',
    flow?.workflows ? flow.workflows.length + (flow.workflows.length === 1 ? ' workflow' : ' workflows') : '',
  ].filter(Boolean);
  const rows = flow?.workflows
    ?.map((w) => {
      const run = flow.recent.find((a) => a.file === w.file);
      return (
        '<li><span>' +
        icon(isBuild(w) ? 'hammer' : 'code', 17) +
        e(w.name) +
        '</span>' +
        (run
          ? link(base + '/actions/runs/' + run.id, run.result + ' · ' + duration(run.seconds))
          : link(base + '/actions', w.state || 'Workflow')) +
        '</li>'
      );
    })
    .join('');
  return (
    '<section class="panel delivery-flow"><div class="delivery-head">' +
    picker +
    '<div class="flow-meta">' +
    badges.map((t) => '<span>' + e(t) + '</span>').join('') +
    '</div>' +
    action +
    '</div>' +
    '<div class="flow-grid">' +
    map(nodes, selected, r, repo) +
    inspector(selected, repo, r) +
    '</div>' +
    '<div class="delivery-note">' +
    (loading
      ? 'Reading branch, workflow and environment evidence…'
      : !flow
        ? 'GitHub delivery evidence unavailable. Showing board data and the reference path.'
        : (flow.profile
            ? link(base + '/blob/HEAD/.github/atlas-sdlc.json', 'Repository path')
            : 'App Launchpad reference path') +
          ' · Counts reflect open board work. Branches, recent runs and deployments are independent snapshots.') +
    '</div></section>' +
    '<div class="flow-sources"><section class="panel"><div class="delivery-head"><h2>Workflow checks</h2>' +
    link(base + '/actions', 'Actions') +
    '</div><ul>' +
    (rows ||
      '<li>' +
        (loading ? 'Loading workflows…' : flow?.workflows ? 'No workflows listed.' : 'Workflow data unavailable.') +
        '</li>') +
    '</ul></section>' +
    '<section class="panel"><div class="delivery-head"><h2>Environments</h2>' +
    link(base + '/deployments', 'Deployments') +
    '</div>' +
    (flow?.environments?.map(deployment).join('') ||
      '<p>' +
        (loading
          ? 'Loading deployments…'
          : flow?.environments
            ? 'No persistent environment reported in the last 50 deployments. Confirm manual releases with the team.'
            : 'Deployment data unavailable.') +
        '</p>') +
    '<div class="delivery-note">Recent public deployment records · Runtime health requires a separate check.</div></section></div>'
  );
}
