// node tests/check-games.cjs [path-to-staged-library]
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const root = fs.realpathSync(process.argv[2] || path.join(__dirname, '..'));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const catalog = read('sw.js').match(/^const CATALOG = (.+);$/m);
assert(catalog, 'Missing offline catalog');
const {games, shell} = JSON.parse(catalog[1]);
const library = read('index.html');
const sha = data => createHash('sha256').update(data).digest('hex');
assert.equal(sha(library), shell.find(f => f.url === 'index.html').sha256, 'Library checksum');
assert.deepEqual(games.map(game => game.id).sort(),
  ['blackthorn', 'dawnmere', 'harthwick', 'music-room', 'saltwind']);
const village = games.find(game => game.id === 'dawnmere');
assert.equal(village.name, 'Greenhollow');
assert.equal(village.world, 'greenhollow');

for (const {id, build, version, files} of games) {
  assert.equal(sha(JSON.stringify(files)).slice(0, 16), version, 'Download version for ' + id);
  const bytes = files.reduce((total, file) => total + file.bytes, 0);
  const card = library.split('data-game="' + id + '"')[1]?.split('</article>')[0];
  assert(card?.includes('data-size="' + bytes + '"'), 'Card size for ' + id);
  assert(card.includes('data-build="' + build + '"'), 'Card build for ' + id);
  const index = id + '/index.html';
  const remaining = new Map();
  for (const file of files) {
    const {url, bytes, sha256} = file;
    const target = path.join(root, url);
    assert.match(url, /^(?:[\w-]+\/)+[\w-][\w.-]*$/);
    assert.equal(fs.realpathSync(target), target, url);
    assert(!remaining.has(url), 'Duplicate file ' + url);
    const data = fs.readFileSync(target);
    assert.equal(data.length, bytes, url);
    assert.equal(sha(data), sha256, url);
    remaining.set(url, file);
  }
  assert(remaining.delete(index), 'Missing launcher ' + index);
  const html = read(index);
  assert.match(build, /^[A-F0-9]{8}$/);
  assert(html.includes('id="gameBuild" data-build="' + build + '"'), index);

  // Match the launcher's actual requests to the offline package exactly once.
  function asset(url, folder, bytes, integrity) {
    assert.match(url, /^(?:\.\.\/)?(?:[\w-]+\/)+[\w-][\w.-]*$/);
    const key = path.posix.join(id, url);
    assert(key.startsWith(folder + '/'), id + ' cannot use ' + url);
    const file = remaining.get(key);
    assert(file, 'Unexpected asset ' + key);
    if (bytes !== undefined) assert.equal(bytes, file.bytes, key);
    if (integrity !== undefined)
      assert.equal(integrity, 'sha256-' + Buffer.from(file.sha256, 'hex').toString('base64'), key);
    remaining.delete(key);
    return key;
  }

  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/gi)];
  if (id === 'music-room') {
    assert.equal(scripts.length, 1, index);
    const [tag, src] = scripts[0];
    const folder = id + '/assets';
    const bundle = asset(src, folder, undefined, tag.match(/integrity="([^"]+)"/)[1]);
    asset(html.match(/url\(([^)]+\.webp)\)/)[1], folder);
    const [, images, banks] = read(bundle).match(/const images=(\{.*\}),banks=(\{.*\});/);
    for (const group of [images, banks])
      for (const {url, bytes} of Object.values(JSON.parse(group))) asset(url, folder, bytes);
  } else {
    assert.equal(scripts.length, 0, index);
    const boot = html.match(/^\}\)\((".*)\);$/m);
    assert(boot, 'Missing world bootstrap in ' + index);
    const [, settings, inputs] = JSON.parse('[' + boot[1] + ']');
    if (id === 'dawnmere') {
      assert.equal(settings.name, village.name);
      assert.equal(settings.spawn.name, village.name);
      assert.match(settings.id, /^greenhollow-/);
      assert.equal(settings.limit, 80);
    }
    assert.deepEqual(Object.keys(inputs).sort(), ['art', 'engine', 'foley', 'styles', 'three', 'world']);
    for (const name of Object.keys(inputs)) {
      const {url, bytes, integrity} = inputs[name];
      assert(bytes && integrity, 'Missing loader metadata for ' + url);
      const world = name === 'world' || name === 'art';
      asset(url, world ? 'fantasy/worlds/' + id : 'fantasy/engine', bytes, integrity);
    }
  }
  assert.deepEqual([...remaining.keys()], [], 'Unused offline files for ' + id);
  console.log(id, build, files.length, 'files verified');
}
