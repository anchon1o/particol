# Probas do recoñecemento de partituras (OMR)

O motor está en `../../omr.js` (JavaScript puro: funciona no navegador e en Node).

## Preparar (unha vez)
```bash
cd tests/omr && npm i            # bibliotecas para xerar partituras e ler PNG/JPEG
cd ../.. && python3 -m http.server 8765 &   # servir a app para xerar as partituras de proba
```
Playwright xa vén instalado no contorno de Claude (`require('playwright')`).

## Xerar partituras de proba
```bash
cd tests/omr && LANG=C.UTF-8 node make-fixtures.js 10 fixtures
```
Crea `fNN.json` (solución) e tres imaxes por partitura: `limpa` (PNG), `escaner` (xiro 0,8°, ruído) e `foto` (xiro 2,3°, desenfoque, luz desigual, JPEG ~150 ppp); máis `fotodura` (~110 ppp). As impares levan liñas de pentagrama negras (edición impresa) e as pares grises (PDF de Particol).

## Medir
```bash
node bench.js fixtures           # todo
node bench.js fixtures escaner   # só un tipo
DEBUG=1 node bench.js fixtures f02-limpa   # comparar compases
WHERE=1 node bench.js fixtures   # onde están os erros
node debug.js fixtures/f02-escaner.jpg saida.png   # imaxe co que ve o recoñecedor
```
Regra: un cambio no motor só se sube se non empeora **limpa** nin **escaner** (notas, armadura, compás, compases).

## Estado (0.14, 10 partituras)
| tipo | armadura | compás | notas |
|---|---|---|---|
| limpa | 100 % | 90 % | 96,5 % |
| escaner | 100 % | 80 % | 89,2 % |
| foto | 40 % | 60 % | 19,6 % |
