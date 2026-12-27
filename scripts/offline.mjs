// Make a standalone game from the same production map that powers the site.
// A release attachment is kept outside dist/ so Pages never ships it twice.
import { build } from 'vite'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'
import { Buffer } from 'node:buffer'

const read = (path) => readFileSync('dist/' + path)
const text = (path) => read(path).toString('utf8')
const game = JSON.parse(readFileSync('package.json', 'utf8')).homepage
const sun = 'data:image/svg+xml;base64,' + read('sun.svg').toString('base64')
const cover = 'data:image/webp;base64,' + read('postcards/1.webp').toString('base64')
const types = {
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.bin': 'application/octet-stream',
  '.webp': 'image/webp',
  '.json': 'application/json',
  '.html': 'text/html;charset=utf-8',
}
function embed(path, bytes = read(path)) {
  const mime = types[extname(path)]
  if (!mime || !/^[\w./-]+$/.test(path)) throw Error('Unrecognised game file ' + path)
  return (
    '<script type="application/octet-stream" data-mime="' +
    mime +
    '" id="asset:' +
    path +
    '">' +
    bytes.toString('base64') +
    '</script>'
  )
}
function credits() {
  const notices = []
  let html = text('credits.html')
    .replaceAll('./sun.svg', sun)
    .replaceAll('src="sun.svg"', 'src="' + sun + '"')
    .replace(
      /<a href="\.\/">(?:Play the game|Return to San Pedro)<\/a>/g,
      '<button type="button" onclick="window.close()">Return to game</button>',
    )
    .replace(
      '</style>',
      'button{cursor:pointer;margin-left:auto;border:1px solid #91e4d6;border-radius:5px;background:transparent;color:#91e4d6;padding:8px 14px;font:inherit}</style>',
    )
  html = html.replace(/href="\.\/licenses\/([\w-]+)\.txt"/g, (_, name) => {
    const body = text('licenses/' + name + '.txt')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
    notices.push(
      '<section id="' +
        name +
        '"><h2>' +
        name +
        '</h2><pre style="white-space:pre-wrap;font-size:14px">' +
        body +
        '</pre></section>',
    )
    return 'href="#' + name + '"'
  })
  if (notices.length !== readdirSync('dist/licenses').length) throw Error('Incomplete offline credits')
  return embed('credits.html', Buffer.from(html.replace('</main>', () => notices.join('\n') + '</main>')))
}

const { output } = await build({
  configFile: false,
  mode: 'offline',
  base: './',
  publicDir: false,
  build: {
    target: 'es2022',
    write: false,
    assetsInlineLimit: 1024 * 1024,
    chunkSizeWarningLimit: 2000,
    cssCodeSplit: false,
    rolldownOptions: {
      input: 'src/main.ts',
      output: { codeSplitting: false },
    },
  },
})
const js = output.find((f) => f.type === 'chunk' && f.isEntry)
const css = output.find((f) => f.fileName.endsWith('.css'))
if (output.length !== 2 || !css || !js || js.imports.length || js.dynamicImports.length)
  throw Error('Offline build must contain exactly one module and one stylesheet: ' + output.map((f) => f.fileName))
const resources = ['art', 'audio', 'postcards', 'data'].flatMap((folder) =>
  readdirSync('dist/' + folder)
    .sort()
    .map((n) => folder + '/' + n),
)
const pack = [credits(), embed('sun.svg'), ...resources.map((path) => embed(path))].join('\n')
const template = readFileSync('index.html', 'utf8')
const html = template
  .replace(/\s*<link rel="(?:manifest|apple-touch-icon|preload)"[^>]*>/g, '')
  .replaceAll('./sun.svg', sun)
  .replace('/postcards/1.webp', cover)
  .replace('href="./credits.html"', 'href="' + game + 'credits.html"')
  .replace('</head>', () => '<style>' + css.source + '</style></head>')
  .replace(
    '<script type="module" src="/src/main.ts"></script>',
    () => pack + '\n<script type="module">' + js.code.replace(/<\/script/gi, '<\\/script') + '</script>',
  )
if (!html.includes('id="asset:data/town.json"') || html.includes('/src/main.ts') || !js.code.includes('asset:'))
  throw Error('Missing offline bootstrap')
mkdirSync('release', { recursive: true })
const file = 'release/san-pedro.html'
writeFileSync(file, html)
console.log(file, Buffer.byteLength(html), 'bytes,', resources.length, 'local game files plus built-in credits')
