/* 打包离线交付版：node tools/pack.js
   产出 dist/StarTideDock-Web.zip、dist/StarTideDock-Web.zip.sha256、dist/manifest.txt。
   包内只有玩家需要的东西：index.html、tests.html、css/、js/、assets/、saves/、README.md 与 docs/ 下的五份说明。
   开发脚本（tools/）、截图录像（shots/）、交接记录与平衡原始数据不进包，它们在源工程里。
   包内文件名全部是英文与数字，避免不同解压软件对中文文件名的编码差异。 */
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const root = path.resolve(__dirname, '..'), NAME = 'StarTideDock-Web';
const INCLUDE = ['index.html', 'tests.html', 'README.md', 'css', 'js', 'assets', 'saves'];
const DOCS = ['manual.md', 'licenses.md', 'test-report.md', 'known-issues.md', 'balance.md'];

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'std-pack-')), top = path.join(stage, NAME);
fs.mkdirSync(top);
const files = [];
function copy(rel) {
  const src = path.join(root, rel), st = fs.statSync(src);
  if (st.isDirectory()) { fs.readdirSync(src).sort().forEach((n) => { if (n !== '.DS_Store') copy(path.join(rel, n)); }); return; }
  if (/[^\x20-\x7e]/.test(rel)) throw new Error('包内文件名含非 ASCII 字符：' + rel);
  const dst = path.join(top, rel); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst);
  fs.utimesSync(dst, new Date('2026-12-30T00:00:00Z'), new Date('2026-12-30T00:00:00Z'));
  files.push({ rel: rel.split(path.sep).join('/'), size: st.size, sha: crypto.createHash('sha256').update(fs.readFileSync(src)).digest('hex') });
}
INCLUDE.forEach(copy);
DOCS.forEach((d) => copy(path.join('docs', d)));

/* 包内自检：页面引用的每个脚本、样式、图片都必须在包里；不允许出现网络地址 */
const html = ['index.html', 'tests.html'].map((f) => fs.readFileSync(path.join(top, f), 'utf8')).join('\n');
const refs = Array.from(html.matchAll(/(?:src|href)="([^"#]+)"/g)).map((m) => m[1]);
const missing = refs.filter((r) => !/^(data:|#)/.test(r) && !fs.existsSync(path.join(top, r)));
const remote = files.filter((f) => /\.(html|css|js)$/.test(f.rel)).filter((f) => /(?:src|href|url\(|import\s|fetch\()\s*['"(]?\s*(?:https?:)?\/\//.test(fs.readFileSync(path.join(top, f.rel), 'utf8')));
if (missing.length) throw new Error('页面引用了包里没有的文件：' + missing.join(', '));
if (remote.length) throw new Error('这些文件里出现了网络地址：' + remote.map((f) => f.rel).join(', '));

const dist = path.join(root, 'dist'), zip = path.join(dist, NAME + '.zip');
fs.mkdirSync(dist, { recursive: true }); if (fs.existsSync(zip)) fs.unlinkSync(zip);
execFileSync('zip', ['-X', '-9', '-q', '-r', zip, NAME], { cwd: stage });
const sum = crypto.createHash('sha256').update(fs.readFileSync(zip)).digest('hex'), size = fs.statSync(zip).size;
fs.writeFileSync(zip + '.sha256', sum + '  ' + NAME + '.zip\n');
const total = files.reduce((a, f) => a + f.size, 0);
fs.writeFileSync(path.join(dist, 'manifest.txt'), [NAME + '.zip', 'SHA-256 ' + sum, '压缩包 ' + size + ' 字节；解压后 ' + files.length + ' 个文件，共 ' + total + ' 字节', '',
  '字节数  SHA-256（前 16 位）  路径'].concat(files.map((f) => String(f.size).padStart(8) + '  ' + f.sha.slice(0, 16) + '  ' + f.rel)).join('\n') + '\n');
fs.rmSync(stage, { recursive: true, force: true });
console.log('已打包 ' + path.relative(root, zip) + '：' + (size / 1024).toFixed(0) + ' KB，' + files.length + ' 个文件（解压后 ' + (total / 1024).toFixed(0) + ' KB）');
console.log('SHA-256 ' + sum);
console.log('页面引用的 ' + refs.length + ' 个本地文件全部在包内；脚本与样式里没有网络地址');
