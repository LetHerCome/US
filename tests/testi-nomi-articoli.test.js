// Controllo dei testi prima della 1.7.2 (24/12/2026): in inglese il nome di chi
// si ama non si traduce, e in italiano «l’8» e «l’11» prendono l'apostrofo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const I18n = require('../i18n.js');

const ROOT = path.resolve(__dirname, '..');
const dict = I18n.compile(require('../i18n-en.js'));

test('i nomi della coppia restano come sono, anche se sono parole del dizionario', () => {
  assert.equal(I18n.lookup(dict, 'Rosa ti pensa ♡'), 'Pink is thinking of you ♡', 'without the names the word is translated');
  I18n.keepNames(['Rosa', ' Domenica ', '', undefined]);
  assert.equal(I18n.lookup(dict, 'Rosa ti pensa ♡'), 'Rosa is thinking of you ♡');
  assert.equal(I18n.lookup(dict, 'Domenica ha giocato, tocca a te'), 'Domenica played, your turn');
  assert.equal(I18n.lookup(dict, 'Rosa'), null, 'a name alone too');
  assert.equal(I18n.lookup(dict, 'La tua persona ti pensa ♡'), 'Your person is thinking of you ♡', 'the default name still is English');
  assert.match(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8'), /keepNames\?\.\(\[name\(own\),name\(partner\)\]\)/);
});

test('l’articolo davanti al giorno', () => {
  assert.equal(I18n.withArticle('8 dicembre'), 'l’8 dicembre');
  assert.equal(I18n.withArticle('11 marzo', 'dal'), 'dall’11 marzo');
  assert.equal(I18n.withArticle('8 marzo 2024', 'Dal'), 'Dall’8 marzo 2024');
  assert.equal(I18n.withArticle(11, 'del'), 'dell’11');
  assert.equal(I18n.withArticle('18 marzo'), 'il 18 marzo');
  assert.equal(I18n.withArticle('3 marzo', 'Il'), 'Il 3 marzo');
  assert.equal(I18n.withArticle('December 8'), 'il December 8', 'English goes on to its dictionary');
});

test('nessuna data nuova con l’articolo fisso', () => {
  const bad = [];
  for (const file of fs.readdirSync(ROOT).filter((f) => f.endsWith('.js') && !f.startsWith('i18n'))) {
    fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n').forEach((line, i) => {
      const rest = line.replace(/\?\?`(?:[Ii]l|[Dd]al|del) \$\{[^`]*`/g, '');
      if (/\b(?:[Ii]l|[Dd]al|[Dd]el) \$\{[^}]*(?:date|Date|day|until|giorno)\b/.test(rest) && !/usIl|usT/.test(line)) bad.push(`${file}:${i + 1}`);
    });
  }
  assert.deepEqual(bad, []);
});

test('i testi composti a pezzi hanno il loro inglese', () => {
  for (const text of ['Accedi con Google: per confermare usa US sul telefono, oppure scrivi a', 'Le voci che hai spento', 'Spente con «Non dirmelo più»', 'Togli la domanda di oggi', 'Ora, facoltativa', 'Una partita?', 'Insieme da, 3 giorni', 'Ricordo aggiunto. 1 foto non è entrata: riprova dall’album', 'partita', 'domanda a due']) {
    assert.ok(I18n.lookup(dict, text), text);
  }
});
