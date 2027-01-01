# free-exercise-db 동작 초안 (152개)

출처: [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db) `dist/exercises.json`, The Unlicense(퍼블릭 도메인).
텍스트·메타데이터만 쓴다. 원본 이미지는 쓰지 않고 `media_url` 은 모두 `null` 이다.

상태: **로컬 검증됨.** 시드는 모두 `draft` 이고 운영 Supabase 에는 적용하지 않았다.

## 파일

| 파일 | 역할 | 손으로 고치나 |
|---|---|---|
| `curation.ko.json` | 원본 id → 한국어 이름·별칭·회원용 큐·운동량·병합 표시 | 예 (여기만 고친다) |
| `source-subset.json` | 선별한 원본 레코드(이미지 경로 제외) + 원본 sha256 | 아니오 (`--source` 로 재생성) |
| `review.json`, `review.csv` | 검수용 요약 목록. CSV 는 엑셀에서 바로 열린다(UTF-8 BOM) | 아니오 |
| `../../lib/exercises/free-exercise-db.ts` | 앱 타입(`ExerciseRecord`)으로 만든 초안 | 아니오 |
| `../../supabase/migrations/20261221010000_free_exercise_db_seed.sql` | draft 시드 + 부위 연결 | 아니오 |

## 다시 만들기

```bash
node scripts/free-exercise-db/build.mjs           # curation 수정 후 산출물 재생성
node scripts/free-exercise-db/build.mjs --check   # 산출물이 최신인지 확인
# 업스트림을 새로 받았을 때 (받은 파일은 빈 새 폴더에 둔다)
node scripts/free-exercise-db/build.mjs --source /path/to/exercises.json
node --test tests/free-exercise-db-seed.test.mjs
```

## 규칙 요약 (자세한 표는 `scripts/free-exercise-db/build.mjs`)

- **템포 3티어** `default_seconds_per_rep`: 느리게 5초(정적 유지·스트레칭·폼롤러·교정·코어 통제형), 보통 3초(일반 근력형), 빠르게 1.5초(유산소·점프). 위에서부터 처음 맞는 규칙이 정한다.
- **태그**: `주동근:<근육>`, `협동근:<근육>`, 부위(코어·허리·어깨·엉덩이·고관절·허벅지·무릎·종아리·발목·등·가슴·팔·손목·목), 난이도(초급·중급), 종류(근력·스트레칭·폼롤러 이완·유산소·점프), `힘:밀기|당기기|버티기`, `관절:복합|단일`, `템포:느리게|보통|빠르게`.
- **분류(category)**: 첫 주동근 기준(예: 복근·척추기립근 → `코어/척추`), 유산소·점프는 `전신/유산소`.
- **병합**: 기본 운동 7개와 같은 동작은 이름·큐·운동량을 기본 운동 그대로 두고 `content_version 2` 초안으로 별칭·태그·템포만 보강한다. 재활 3개는 재활 DB 이름·큐를 따른다.

## 게시하려면

검수 후 행마다 `reviewed_by`, `reviewed_at` 을 채우고 `status = 'published'` 로 바꾼다. 버전 보호 트리거가 출처·검수자·검수일이 없으면 게시를 막는다.
