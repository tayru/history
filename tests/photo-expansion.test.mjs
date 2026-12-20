import { reviewedArchivePhoto } from '../archive-photo-rights.mjs';
import { readDetails } from '../catalogue-details.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { regionalMedia } from '../regional-media.mjs';
import { additionalMedia } from '../empire-import.mjs';
import { empireMedia } from '../empire-media.mjs';
import { checkCredit } from '../public-rights.mjs';
import { commonsThumbs } from '../src/commonsThumbs.mjs';
import expansion from '../data/empire/photo-expansion.json' with { type: 'json' };
import guideNumbers from '../data/empire/guide-numbers.json' with { type: 'json' };
import index from '../data/image-index.json' with { type: 'json' };
import blocked from '../data/links-only.json' with { type: 'json' };

const archive = (file) =>
  JSON.parse(gunzipSync(readFileSync(new URL('../data/empire/' + file + '.json.gz', import.meta.url))));

test('Для PD-self и TIFF проверены оригинал, загрузчик или JPEG-миниатюра', () => {
  const rows = Object.entries(expansion).filter(([, p]) => p.sourceMatch);
  assert.ok(rows.length >= 106);
  assert.ok(rows.filter(([, p]) => p.jpegPreview).length >= 19);
  assert.ok(rows.filter(([, p]) => p.basis === 'PD-self').length >= 29);
  const d = readDetails();
  for (const [id, p] of rows) {
    assert.ok(p.note.includes(id));
    assert.ok(['P18', 'guideImage', 'number', 'category'].includes(p.sourceMatch));
    if (p.sourceMatch === 'number') assert.match(p.heritageNumber, /^\d{10}$/);
    if (p.sourceMatch === 'category') assert.ok(p.commonsCategory && p.note.includes(p.commonsCategory));
    if (p.guideRevision) {
      assert.equal(p.guideNumber, d[id].voyageId, id);
      assert.equal(p.guideRevision, 'https://ru.wikivoyage.org/w/index.php?oldid=' + d[id].rev);
    } else assert.ok(p.entityRevision);
    if (p.license === 'Public domain') {
      if (reviewedArchivePhoto(id, p)) {
        assert.equal(reviewedArchivePhoto(id, { ...p, originalSha1: '0'.repeat(40) }), false);
        assert.equal(reviewedArchivePhoto(id, { ...p, revision: '' }), false);
        continue;
      }
      assert.equal(p.basis, 'PD-self');
      assert.equal(p.declaration, p.revision);
      assert.equal(p.terms, p.source);
      assert.ok(Date.parse(p.uploaded) <= Date.parse(p.checked));
      if (p.uploader.toLowerCase() !== p.account.toLowerCase()) {
        assert.equal(p.account.toLowerCase(), 'sk');
        assert.equal(p.uploader, 'Sasha Krotov');
        assert.equal(p.redirect, 'https://commons.wikimedia.org/w/index.php?oldid=46670611');
      }
    } else if (!p.jpegPreview) continue;
    const credit = [p.source, p.author, p.license, p.terms];
    const row = [p.file, ...credit.slice(1), p.originalSha1, p.checked.slice(0, 10), p.linkedBy];
    assert.deepEqual(empireMedia({ [id]: credit }, {}, {}), {});
    assert.throws(() =>
      additionalMedia({ [id]: [...row.slice(0, 4), '0'.repeat(40), ...row.slice(5)] }, {}, {})
    );
    assert.throws(() => additionalMedia({ [id]: [p.file, 'Another', ...row.slice(2)] }, {}, {}));
    if (!p.jpegPreview) continue;
    assert.match(p.file, /\.tiff?$/i);
    assert.ok(p.jpegBytes > 0);
    const media = empireMedia({ [id]: credit }, {}, {}, { [id]: row })[id];
    assert.match(media.remote, /\/lossy-page1-960px-.*\.jpg$/);
    assert.match(media.thumb, /\/lossy-page1-250px-.*\.jpg$/);
  }
});

test('Новые снимки сохраняют привязку, авторство и условия до сборки', () => {
  const { main, extra, withheld } = regionalMedia(index, blocked);
  const details = readDetails();
  const previous = archive('commons');
  const hashes = new Set(Object.values(previous).map((row) => row[4]));
  const files = new Set(Object.values(previous).map(([name]) => name.normalize()));
  const reviewed = Object.values(expansion).filter((photo) => photo.visual);
  assert.equal(Object.keys(expansion).length - reviewed.length, 278);
  assert.ok(reviewed.length >= 69);
  assert.ok(reviewed.filter((photo) => photo.attribution).length >= 17);
  const kostroma = reviewed.filter((photo) => photo.voyageRevision);
  assert.ok(kostroma.length >= 28);
  assert.equal(new Set(kostroma.map((photo) => photo.heritageId)).size, kostroma.length);
  const matched = reviewed.filter((photo) => photo.referenceId);
  const additions = reviewed.filter((photo) => photo.matchMethod);
  const galleries = reviewed.filter((photo) => photo.galleryMatch);
  const numbered = reviewed.filter((photo) => photo.guideArchive);
  assert.ok(numbered.length >= 91);
  assert.equal(new Set(numbered.map((photo) => photo.guideNumber)).size, numbered.length);
  assert.ok(galleries.length >= 98);
  assert.deepEqual(
    new Set(galleries.map((photo) => photo.galleryMatch)),
    new Set(['number', 'category', 'depicts'])
  );
  assert.ok(additions.length >= 166);
  assert.deepEqual(
    new Set(additions.map((photo) => photo.matchMethod)),
    new Set(['image', 'number', 'category'])
  );
  const pilot = JSON.parse(readFileSync(new URL('../data/collection.json', import.meta.url)));
  const pilotFiles = new Set(
    Object.values(pilot).flatMap((photos) => photos.filter((p) => !p.context).map((p) => p.url))
  );
  assert.ok(matched.length >= 259);
  assert.equal(new Set(matched.map((photo) => photo.referenceId)).size, matched.length);
  for (const photo of matched) {
    assert.match(photo.referenceId, /^\d{10}$/);
    assert.match(photo.linkedBy, /^Q[1-9]\d*$/);
    assert.ok(photo.note.includes(photo.referenceId));
    assert.ok(!photo.voyageRevision);
    assert.ok(!pilotFiles.has(photo.source), photo.file);
  }
  for (const [reg, photo] of Object.entries(expansion)) {
    const { file, author, license, terms, source, linkedBy, originalSha1 } = photo;
    assert.match(reg, /^\d{15}$/);
    assert.match(originalSha1, /^[a-f0-9]{40}$/, reg);
    assert.ok(!files.has(file.normalize()), reg);
    files.add(file.normalize());
    if (photo.visual) {
      assert.equal(photo.visual, true, reg);
      assert.match(photo.responseSha256, /^[a-f0-9]{64}$/, reg);
      assert.ok(photo.note.trim().length > 20, reg);
      if (photo.attribution || photo.artist) {
        assert.ok(photo.artist.trim(), reg);
        assert.equal(author, photo.attribution, reg);
      }
      if (photo.transfer === 'ru.wikipedia') assert.equal(license, 'CC0', reg);
      if (photo.alternative === 'GFDL') assert.match(license, /^CC BY/, reg);
      if (photo.evidence) assert.equal(new URL(photo.evidence).protocol, 'https:', reg);
    }
    if (photo.voyageRevision) {
      assert.match(photo.heritageId, /^44\d{8}$/, reg);
      assert.match(photo.voyagePage, /^Культурное наследие России\/Костромская область\//, reg);
      assert.equal(
        photo.voyageRevision,
        'https://ru.wikivoyage.org/w/index.php?oldid=' + details[reg].rev,
        reg
      );
    }
    if (photo.guideArchive) {
      assert.equal(photo.guideArchive, true, reg);
      assert.ok(photo.visual && photo.note.includes(reg), reg);
      assert.ok(!pilotFiles.has(source), reg);
      const [number, revision] = guideNumbers[reg];
      assert.match(number, /^\d{10}$/, reg);
      assert.equal(photo.guideNumber, number, reg);
      assert.equal(details[reg].voyageId, number, reg);
      assert.ok(photo.note.includes(number), reg);
      assert.match(photo.guidePage, /^Культурное наследие России\//, reg);
      assert.equal(photo.guideRevision, 'https://ru.wikivoyage.org/w/index.php?oldid=' + revision, reg);
    }
    if (photo.galleryMatch) {
      assert.ok(photo.visual && photo.note.includes(reg), reg);
      assert.ok(!pilotFiles.has(source), reg);
      assert.equal(photo.matchMethod, undefined, reg);
      if (photo.galleryMatch === 'number') {
        assert.match(photo.heritageNumber, /^\d{10}$/, reg);
        assert.ok(photo.note.includes(photo.heritageNumber), reg);
      } else if (photo.galleryMatch === 'category') {
        assert.ok(photo.commonsCategory.trim() && photo.note.includes(photo.commonsCategory), reg);
      } else {
        assert.equal(photo.galleryMatch, 'depicts', reg);
        assert.equal(photo.depicts, linkedBy, reg);
        assert.match(photo.mediaInfo, /^M[1-9]\d*$/, reg);
      }
    }
    if (photo.matchMethod) {
      assert.ok(photo.visual && photo.note.includes(reg), reg);
      assert.ok(!pilotFiles.has(source), reg);
      if (photo.matchMethod === 'image') {
        assert.match(photo.guideNumber, /^\d{10}$/, reg);
        assert.equal(photo.guideNumber, details[reg].voyageId, reg);
        assert.match(photo.guidePage, /^Культурное наследие России\//, reg);
        assert.equal(
          photo.guideRevision,
          'https://ru.wikivoyage.org/w/index.php?oldid=' + details[reg].rev,
          reg
        );
      } else if (photo.matchMethod === 'number') {
        assert.match(photo.heritageNumber, /^\d{10}$/, reg);
        assert.ok(photo.note.includes(photo.heritageNumber), reg);
      } else {
        assert.equal(photo.matchMethod, 'category', reg);
        assert.ok(photo.commonsCategory.trim() && photo.note.includes(photo.commonsCategory), reg);
      }
    }
    if (photo.registryMatch) {
      assert.equal(linkedBy, reg);
      assert.ok(details[reg]?.ref);
      assert.equal(photo.entityRevision, undefined);
      assert.ok(photo.visual && photo.registryMatch.length > 20);
      assert.equal(decodeURIComponent(new URL(photo.evidence).pathname.split('/').pop()), file);
    } else if ((photo.voyageRevision || photo.guideRevision) && !details[reg].qid) {
      assert.equal(linkedBy, photo.voyagePage || photo.guidePage, reg);
      assert.equal(photo.entityRevision, undefined, reg);
    } else {
      assert.equal(details[reg]?.qid, linkedBy, reg);
      assert.match(photo.entityRevision, /^https:\/\/www\.wikidata\.org\/w\/index\.php\?oldid=\d+$/);
    }
    assert.ok(!main[reg] && !previous[reg] && !withheld.has(reg) && !hashes.has(originalSha1), reg);
    hashes.add(originalSha1);
    assert.equal(source, 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file));
    assert.match(photo.revision, /^https:\/\/commons\.wikimedia\.org\/w\/index\.php\?oldid=\d+$/);
    checkCredit({ file, author, license, terms, url: source });
    const row = extra.get(reg);
    assert.ok(row, reg);
    const hash = row[4];
    assert.deepEqual(
      row,
      [file, author, license, terms, hash, photo.checked.slice(0, 10), linkedBy, ...(photo.smallOriginal ? [photo.previewWidth] : photo.pngPreview ? ['png'] : [])],
      reg
    );
    assert.equal(
      decodeURIComponent(commonsThumbs(file, hash, row[7]).remote),
      decodeURIComponent(photo.preview),
      reg
    );
    if (photo.smallOriginal) {
      assert.match(photo.preview, /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[a-f0-9]\/[a-f0-9]{2}\//);
      assert.ok(photo.originalBytes > 0 && photo.originalBytes <= 2000000);
      assert.ok(photo.previewWidth >= 400 && photo.previewWidth < 960);
    } else assert.equal(photo.previewWidth, 960, reg);
    assert.ok(photo.previewHeight > 0, reg);
  }
});
