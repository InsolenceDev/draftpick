import { build } from 'esbuild'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'

await mkdir('dist', { recursive: true })
for (const file of ['index.html','mark.svg','app.css']) await copyFile('src/'+file, 'dist/'+file)
for (const font of ['commissioner','source-serif-4']) {
  await copyFile('node_modules/@fontsource-variable/'+font+'/files/'+font+'-latin-wght-normal.woff2', 'dist/'+font+'.woff2')
}
await build({
  entryPoints: ['src/app.js','src/worker.js'],
  bundle: true,
  target: 'es2022',
  format: 'esm',
  splitting: true,
  outdir: 'dist',
  minify: true,
  legalComments: 'inline'
})

const notices = await Promise.all(
  ['diff', 'lucide', '@fontsource-variable/commissioner', '@fontsource-variable/source-serif-4']
    .map(async name => name + '\n\n' + await readFile('node_modules/'+name+'/LICENSE','utf8'))
)
await writeFile('dist/licenses.txt',[await readFile('LICENSE','utf8'),...notices].join('\n\n-----\n\n'))
