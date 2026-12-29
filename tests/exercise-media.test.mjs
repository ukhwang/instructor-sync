import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

const {
  exerciseMediaSources,
  getExerciseMedia,
  getHomeworkExerciseDescription,
  getHomeworkExerciseMedia,
} = loadModule('lib/exercise-media.ts');

test('known seed exercise resolves a bundled poster without a database field', () => {
  const media = getExerciseMedia('  글루트 브릿지  ');
  assert.equal(media.poster, '/exercise-media/glute-bridge.svg');
  assert.deepEqual(exerciseMediaSources(media), ['/exercise-media/glute-bridge.svg']);
});

test('media sources preserve MP4, animated image, then poster priority', () => {
  assert.deepEqual(exerciseMediaSources({
    video: '/movement.mp4',
    animatedFallback: '/movement.webp',
    poster: '/movement.svg',
    alt: 'Movement guide',
  }), ['/movement.mp4', '/movement.webp', '/movement.svg']);
});

test('unknown and blank exercise names remain text-only', () => {
  assert.equal(getExerciseMedia('Custom movement'), null);
  assert.equal(getExerciseMedia(''), null);
});

test('homework snapshot media and guidance take priority over legacy name fallback', () => {
  const item = {
    name: 'Custom movement',
    cue: '',
    exercise_snapshot: {
      name: 'Reviewed movement',
      media_url: 'https://cdn.example.test/reviewed.svg',
      media_alt: '검토된 동작 안내',
      default_cue: '저장 당시 검토된 안내입니다.',
    },
  };
  assert.deepEqual(getHomeworkExerciseMedia(item), {
    poster: 'https://cdn.example.test/reviewed.svg',
    alt: '검토된 동작 안내',
  });
  assert.equal(getHomeworkExerciseDescription(item), '저장 당시 검토된 안내입니다.');
});

test('사용권이 확인되지 않은 외부 이미지는 어떤 동작에서도 내보내지 않는다', () => {
  const { usableMediaUrl } = loadModule('lib/media-license.ts');
  const { getAllExercises, toPickerItem } = loadModule('lib/exercises/master-db.ts');
  const { REHAB_EXERCISES } = loadModule('lib/exercises/rehab-db.ts');
  assert.equal(usableMediaUrl('https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/a.gif'), null);
  assert.equal(usableMediaUrl('https://github.com/a/b.gif'), null);
  assert.equal(usableMediaUrl('https://cdn.jsdelivr.net/npm/x/a.gif'), null);
  assert.equal(usableMediaUrl('//evil.test/a.gif'), null);
  assert.equal(usableMediaUrl('javascript:alert(1)'), null);
  assert.equal(usableMediaUrl('/exercise-media/glute-bridge.svg'), '/exercise-media/glute-bridge.svg');

  const checkLocalSvg = (url, label) => {
    assert.ok(url && url.startsWith('/exercise-media/') && url.endsWith('.svg'), `${label}: ${url}`);
    const filePath = `public${url}`;
    assert.equal(existsSync(filePath), true, `${label} missing ${filePath}`);
    const body = readFileSync(filePath, 'utf8');
    const stripped = body.replaceAll('xmlns="http://www.w3.org/2000/svg"', '');
    assert.equal(/https?:\/\//i.test(stripped), false, `${label} external URL in ${filePath}`);
    assert.equal(/<script/i.test(body), false, `${label} script tag in ${filePath}`);
  };

  for (const name of ['스쿼트', '데드버그 (Dead Bug)', '플랭크', '런지', '버드독 (Bird Dog)', '고양이-소 자세']) {
    const media = getExerciseMedia(name);
    checkLocalSvg(media?.poster, name);
  }
  for (const ex of REHAB_EXERCISES) {
    checkLocalSvg(ex.posterUrl, ex.id);
    const media = getExerciseMedia(ex.name);
    checkLocalSvg(media?.poster, ex.name);
  }
  for (const item of getAllExercises()) {
    const picker = toPickerItem(item);
    assert.equal(`${picker.gifUrl}${picker.posterUrl}`.includes('github'), false, item.id);
    assert.equal(`${picker.gifUrl}${picker.posterUrl}`.includes('jsdelivr'), false, item.id);
  }
});
