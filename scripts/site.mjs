// The installation for players is independent of both trailer files.
// Include them only when preparing the complete site for hosting.
import { build } from 'vite'
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'

const files = ['san-pedro.mp4', 'san-pedro-vertical.mp4']
for (const file of [
  'dist/index.html',
  'dist/share.jpg',
  'dist/credits.html',
  ...files.map((name) => 'media/' + name),
]) {
  if (!statSync(file, { throwIfNoEntry: false })?.size) throw Error('Missing site asset ' + file)
}
await build({
  configFile: false,
  root: 'trailer',
  publicDir: false,
  base: './',
  build: { target: 'es2022', outDir: '../dist/trailer', emptyOutDir: true },
})
// A messaging app fetches HTML without running the film selector. Give each
// cut a stable address with matching dimensions. The adaptive page is neutral.
const folder = 'dist/trailer/'
const template = readFileSync(folder + 'index.html', 'utf8')
const [head, body] = template.split('</head>')
const root = new URL('./trailer/', JSON.parse(readFileSync('package.json', 'utf8')).homepage)
for (const [index, page] of ['launch.html', 'vertical.html'].entries()) {
  const url = new URL(page, root)
  const video = new URL('../media/' + files[index], root)
  const tags = [
    ['type', 'video.other'],
    ['video', video.href],
    ['video:type', 'video/mp4'],
    ['video:width', index ? 1080 : 1920],
    ['video:height', index ? 1920 : 1080],
  ].map(([key, value]) => '<meta property="og:' + key + '" content="' + value + '" />')
  const metadata = head
    .replaceAll(root.href, url.href)
    .replace('<meta property="og:type" content="website" />', tags.join('\n    '))
    .replaceAll('Launch trailer', index ? 'Vertical cut' : 'Launch trailer')
    .replace('Watch the launch trailer', index ? 'Watch the vertical cut' : 'Watch the launch trailer')
  if (!metadata.includes(video.href) || !metadata.includes(url.href))
    throw Error('Missing trailer metadata for ' + page)
  writeFileSync(folder + page, metadata + '</head>' + body)
}
mkdirSync('dist/media', { recursive: true })
for (const name of files) copyFileSync('media/' + name, 'dist/media/' + name)
writeFileSync('dist/.nojekyll', '')
console.log('Packaged the game and both launch films in dist/')
