// 빌드된 dist/index.html 에 HTML 내보내기(buildFile)가 기대하는 표시가 제자리에 있는지 확인
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const at = s => src.indexOf(s);
const need = (ok, msg) => { if (!ok) { console.error('template.mjs: ' + msg); process.exit(1); } };
need(at("const FILE_ID='") >= 0 && at('const EMBEDDED=') >= 0, '데이터 스크립트가 없음');
need(at('const EMBEDDED=') < at('<script type="module"'), '데이터 스크립트가 코드보다 뒤에 있음');
need(at('<div id="snap"></div>') > at('</head>'), '미리보기 자리가 없음');
console.log('dist/index.html ' + Math.round(src.length / 1024) + 'KB');
