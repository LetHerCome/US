// personaggi.js without the avatars (avatar.js not loaded): the old shapes, the
// fallback the module still draws when window.UsAvatar is missing. Loaded in a
// fresh context with no `require`, so the avatar module cannot be found.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'personaggi.js'), 'utf8');

function loadShapes() {
  const module = { exports: {} };
  vm.runInNewContext(SRC, { module, console });
  return module.exports;
}

module.exports = { loadShapes };
