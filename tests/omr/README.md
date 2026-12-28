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
Crea `fNN.json` (solución) e as imaxes de cada partitura: `limpa` (PNG), `escaner` (xiro 0,8°, ruído) e `foto` (xiro 2,3°, desenfoque, luz desigual, JPEG ~150 ppp); máis `fotodura` (~110 ppp) e `curva` (páxina de libro curvada cara ao lombo e en perspectiva, xiro 1,2°). As impares levan liñas de pentagrama negras (edición impresa) e as pares grises (PDF de Particol).

## Estrutura (0.20)
`STRUCT=1 LANG=C.UTF-8 node make-fixtures.js 10 fixtures-struct` → C e ¢ en vez de 4/4 e 2/2, repetición nos compases 5–8 con casillas 1.ª (8) e 2.ª (9), cambio de compás no 9, Fine no 4 e D.C. al Fine no 12 (a solución leva `times`, `reps`, `voltas` e `jumps`). O bench mide tamén «casillas» e a confianza («conf media ben/mal», «marcas: …»). `node bench.js fixtures-struct` engade «cambios» e «repeticións» e os inclúe en «estrutura». Estado: limpa/escaner/curva 100 %, foto 80 %, fotodura 10 % (puntos de repetición borrosos).

0.23: `STRUCT=1` leva tamén segno no compás 2 e coda no 11 (a solución leva `marks`; o bench mide «sinais»). Os modelos do segno e da coda xéranse con `LANG=C.UTF-8 node make-marks.js`. Estado: sinais limpa/escaner/foto 100 %, curva 90 %, fotodura 50 %; sen falsos positivos en f01–f20.

0.24: nas pares de `STRUCT=1` van «To Coda» no compás 4 e «D.S. al Coda» no 12 (nas impares, Fine e D.C. al Fine); o bench mide «saltos». Os modelos dos textos xéranse con `LANG=C.UTF-8 node make-words.js` (non precisa a app). Estado: saltos limpa/escaner/foto 100 %, curva 90 %, fotodura 70 % (os fallos son de compases mal contados); ningún salto falso en f01–f20.

0.25: anotacións a cor. `LANG=C.UTF-8 node make-ink.js fixtures fixtures-ink` (precisa `fixtures/`) debuxa en cada partitura un círculo vermello, unha nota e un «3» a bolígrafo azul, marcador amarelo, unha respiración e un «p» laranxa e un «2» vermello (catro compases, solución en `ink`) → `tinta` (PNG) e `tintafoto` (degradación «foto»). `bench.js` separa a tinta de cor con `OMR.inkGray` (`INK=omit` por defecto; `INK=read` lea coma impresa; `INK=off` como antes) e mide «anotacións atopadas» e «compases sen anotación falsa». Estado: tinta notas 87,3 → 96,5 % (igual ca sen anotacións), estrutura 90 → 100 %; tintafoto notas 72,8 → 80,7 %, estrutura 80 → 100 %; anotacións atopadas 100 %, falsas 0–1 de 80; f01–f10 sen cambios e sen anotacións falsas.

0.27: correccións a man. `LANG=C.UTF-8 node make-corr.js fixtures fixtures-corr` escribe a bolígrafo azul dúas cabezas na columna de notas impresas (2.ª ou 3.ª por riba ou por baixo; a solución leva a nota corrixida, `corr`) → `corr` (PNG) e `corrfoto`. Medir con `INK=read node bench.js fixtures-corr`. Estado: corr notas 91,5 → 96,5 %, corrfoto 74,9 → 79 % (como sen anotacións); f01–f10 e `fixtures-ink` en modo omitir idénticos; `INK=read` en `fixtures-ink`: tinta 87,3 → 92,8 %, tintafoto 73,1 → 72,6 %.

0.31: notas riscadas. `LANG=C.UTF-8 STRIKE=1 node make-corr.js fixtures fixtures-tach` risca a bolígrafo azul dúas notas impresas (raia ou X; a solución leva un silencio da mesma figura) → `tach` e `tachfoto`. Medir con `INK=read node bench.js fixtures-tach`. Estado: tach notas 93,1 → 96,3 %, tachfoto 77 → 78,3 % (moitas raias finas pérdense ao degradar a foto); f01–f10, `fixtures-corr` e `fixtures-ink` (omitir e ler) idénticas.

0.32: lapis de grafito. `LANG=C.UTF-8 PENCIL=1 node make-ink.js fixtures fixtures-lapis` debuxa as mesmas anotacións ca `make-ink.js` (sen marcador) en gris grafito con gran → `lapis` (PNG) e `lapisfoto`. Medir con `node bench.js fixtures-lapis`. Estado: lapis notas 83,8 → 92,4 % (igual ca a limpa), estrutura 85 → 95 %, anotacións atopadas 0 → 100 % sen ningunha falsa; lapisfoto igual ca antes (nas fotos borrosas o lapis non se separa). f01–f20 limpa/escáner/foto/fotodura idénticas, curva notas 83,5 → 86,8 % (restos das liñas grises curvadas); `fixtures-ink`, `-corr` e `-tach` idénticas.

0.33: lapis en fotos borrosas (lapisfoto): anotacións atopadas 0 → 86,7 %, notas 61,1 → 68,6 %, estrutura 70 → 80 %, compases sen anotación falsa 93,3 %. f01–f20 (todas), `fixtures-ink` (omitir e ler), `-corr`, `-tach`, `-struct` e `-key` idénticas. Ollo: as casillas de `fixtures-struct` en foto son o primeiro que se rompe se o lapis en fotos colle de máis.

0.34: lapis que cruza o pentagrama en fotos (20 partituras, `make-fixtures.js 20` + `PENCIL=1 make-ink.js`): lapisfoto compases 80 → 95 %, estrutura 75 → 95 %, anotacións atopadas 85 → 95 %, sen anotación falsa 95 → 98,3 %, notas 66,6 → 75,5 %. f01–f20 (todas), `-struct`, `-key`, `-ink` (omitir e ler), `-corr`, `-tach` e `lapis` idénticas. Queda f11 (un sistema enteiro sen barras).

0.35: lapis en fotos de pouca resolución. `PENCIL=1 make-ink.js` xera tamén `fNN-lapisfotodura.jpg` (degradación «fotodura», ~110 ppp). lapisfotodura (20): anotacións atopadas 0 → 80 %, compases 55 → 70 %, estrutura 45 → 70 %, notas 46,3 → 53,7 %, sen anotación falsa 93,9 %. f01–f20 limpa/escáner/foto/curva, `-lapis` (lapis, lapisfoto), `-ink` idénticas; fotodura notas 59,7 % igual (7 compases co «0» do tempo como anotación falsa), `-struct` e `-key` fotodura iguais ou algo mellor.


0.36: texto gris impreso nas fotos (o «0» de «♩ = 90») xa non se toma por lapis. fotodura (20): compases sen anotación falsa 96,7 → 98,3 %, notas iguais; lapisfotodura: sen anotación falsa 90,6 → 92,2 %, notas 47,3 → 47,0 %; `-struct` fotodura notas 46,8 → 47,9 %, casillas 40 → 50 %; limpa, escáner, foto, curva, `-ink` (tintafoto) e lapisfoto idénticas.

0.37: acordes. `CHORD=1 LANG=C.UTF-8 node make-fixtures.js 10 fixtures-chord1` (un terzo das notas con acorde: terceira, quinta, tríade, sexta, segunda) e `CHORD=2 … 20 fixtures-chord` (ademais, a plica cortada entre a cabeza onde nace e a seguinte en 2 de cada 3 acordes). O bench compara a nota co acorde enteiro (alturas ordenadas) e mide «acordes» e «notas soltas sen acorde falso». Estado: chord1 notas limpa 30,3 → 87,1 %, escáner 31,1 → 89,2 %, foto 15,3 → 56,7 %, fotodura 5,6 → 26,1 %; chord limpa 26,9 → 77,5 %, escáner 24,0 → 84,8 %, foto 15,2 → 54,3 %. f01–f20 limpa e escáner idénticas; foto 73,2 → 72,8 %, fotodura 50,2 → 50,0 %; `-struct`, `-lapis`, `-ink` iguais ou ±0,5.
0.38: armadura de cortesía. Particol debúxaa ao final do sistema anterior a un cambio de armadura, así que `KEYCH=1` (volta no compás 10, comezo de sistema) xa a leva: hai que rexenerar `fixtures-key`. Estado: limpa compases 100 %, armaduras 100 %, notas 95,8 %; escáner 80 % / 90 % / 93,5 %; foto 80 % / 40 % / 74 %; curva notas 59 %. f01–f20, `-struct` e `-chord1` idénticas.

0.39: altura −1 en fotos con liñas negras (cabeza nun espazo cun recadro de 1,2–1,4 espazos → centro do recadro). f01–f20 alturas: foto 85,5 → 90,5 %, fotodura 74,5 → 83 %, curva 83 → 84,5 %; notas foto 73,6 → 74,1 % (o resto dos erros da mesma nota son de figura); limpa e escáner idénticas; `-chord1`, `-key`, `-struct`, `-lapis` iguais ou algo mellor.

0.40: luz de cores (fotos con lámpada cálida e luz azulada). `fixtures-cast`: desde `fixtures-ink/fNN-tinta.png`, escala 0,8, desenfoque 0,8, curva de tons por canle (esquerda γ=(0,8;1;1,5), dereita (1,4;1,1;0,8)), luz (esquerda ×(1;0,93;0,72), dereita ×(0,84;0,97;1), sombra abaixo á dereita −25 %), ruído σ 5, JPEG 80 (`fNN-cast.jpg`; solución = a de `fixtures-ink`). Estado: estrutura 45 → 95 %, notas 79,4 → 83,7 %, sen anotación falsa 93,8 → 97,5 %, anotacións atopadas 97,5 % igual. f01–f20, `-ink` (omitir e ler), `-corr`, `-tach`, `-lapis`, `-struct` idénticas.

0.41: sistemas sen raia inicial (0k, Don Pasquale). `LANG=C.UTF-8 node make-sys.js 9 fixtures-sys` xera voz e piano sen a raia que une o sistema (modos: chave + barras unidas no piano, sen chave + barras unidas, chave + barras separadas) en `limpa`, `escaner` e `bit` (1 bit, puntos de suciedade); `node bench-sys.js` mide sistemas ben agrupados, 3 partes, claves, compases e notas de cada parte. Estado: sistemas 0 → 100 % limpa, 89 % escáner/bit (un sistema dun só compás perde o pentagrama da voz); notas 3,8 → 95,8 / 94,9 / 91,8 %. f01–f20, `-struct`, `-chord1`, `-key`, `-ink` idénticas.

0.42: pentagramas curtos e liñas xunto ao lombo. bench-sys: notas bit 91,8 → 94,8 %, compases 78 → 100 %. f01–f20 curva notas 76,6 → 80,9 %, fotodura 53,4 → 54,0 %; `-chord1` escáner compases 70 → 100 %, notas 89,6 → 92,3 %; `-key` curva notas 44,7 → 53,2 %; `-lapis` igual (lapis: 1 compás máis con anotación falsa), `-ink` (omitir e ler) e `-struct` idénticas. Anotacións falsas nas curvas (contadas coas zonas de `inkGray`): f01–f20 17 → 1, `-chord1` 9 → 4.

0.43: voz e piano en foto. `PHOTO=1 node make-sys.js 9 fixtures-sysp` engade `foto` e `curva`; `PHOTO=1 FADE='#b0b0b0' node make-sys.js 9 fixtures-sysf` debuxa ademais a raia inicial en gris claro (esvaída). bench-sys: sysf claves 33 → 100 %, notas limpa 72,5 → 98,4 %, foto 22,2 → 92,0 %, curva 66,8 → 93,9 %; sysp foto compases 88,9 → 100 %, notas 77,9 → 90,6 %; fixtures-sys bit 94,6 → 95,8 %. f01–f20 (curva 81,0 → 81,2 %), `-struct`, `-chord1`, `-lapis`, `-ink` idénticas.

0.44: silencios lidos como notas (0f). Cabeza chea sen plica e sen acorde → fóra antes de buscar silencios; silencio co puntillo pegado → partido pola columna con menos tinta. f01–f20 notas: foto 79,1 → 81,6 %, curva 81,0 → 82,2 %, fotodura 46,8 → 47,8 %, limpa e escáner idénticas; `-struct` limpa 94,0 → 95,3, escáner 94,6 → 96,3, foto 72,8 → 76,6 %; `-key` foto 68,4 → 71,9 %; `-chord1` escáner +1 nota, foto 58,1 → 59,3 %, limpa idéntica; `-ink` tintafoto 73,4 → 75,9 %; `-lapis` lapisfoto 71,0 → 73,8 %; `-tach` (INK=read) tachfoto 72,7 → 75,1 %; bench-sys `-sys` idéntico, `-sysf` foto 91,6 → 92,3 %, curva 94,7 → 95,6 %.

0.45: brancas lidas como negras nas fotos (`grayHollow`, imaxe en grises). f01–f20 notas: foto 76,9 → 78,6 %, fotodura 56,0 → 58,7 %, curva 85,7 → 85,9 %, limpa e escáner idénticas (erro «figura h→q» 57 → < 9); `-struct` foto 76,6 → 78,7 %, fotodura 36,1 → 38,8 %; `-key` foto 66,8 → 68,7 %; `-chord1` foto 59,1 → 61,6 %, curva 75,7 → 76,9 %; `-ink` tintafoto 81,2 → 82,9 %. (Ollo: as porcentaxes base desta execución saen algo distintas das anteriores porque as fotos de proba rexenéranse.)

0.46: pentagrama desprazado pola fila de guións das notas agudas e redondas nun espazo. f01–f20 notas: limpa 92,3 → 95,6 %, foto 78,9 → 83,1 %, curva 83,1 → 86,5 %, fotodura 55,9 → 58,9 %, escáner idéntico; `-chord1` limpa 88,0 → 94,8 %, foto 60,0 → 66,3 %, curva 69,4 → 83,8 %; `-ink` tinta 92,3 → 95,6 %, tintafoto 77,4 → 81,7 %; `-struct` limpa +1, fotodura −1 nota; `-key` fotodura 41,3 → 40,6 %; bench-sys idéntico.

0.47: fotos — dúas barras de unión pegadas (grises) e puntillos pegados por restos de liña. f01–f20 notas: foto 83,1 → 84,0 %, fotodura 58,9 → 64,4 %, curva 86,5 → 86,6 %, limpa e escáner idénticas; `-struct` foto 80,0 → 80,9, fotodura 48,1 → 53,7 %; `-key` foto 72,6 → 73,5, fotodura 40,6 → 45,1 %; `-chord1` fotodura 28,0 → 30,1 %; `-ink` tintafoto 81,7 → 82,6 %; bench-sys idéntico. Erro «figura 16→8» deixou de estar entre os máis frecuentes; «puntillo 1→0» nas fotos 13 → 3 (compases con igual número de notas).

0.48: fotos — silencios de branca engordados, corchete pechado lido como cabeza, cabezas duplicadas. f01–f20 notas: foto 84,0 → 92,7 %, fotodura 64,4 → 78,3 %, curva 86,6 → 93,5 %, limpa 95,6 → 95,7, escáner 95,7 → 95,9 %; `-struct` foto 81,6 → 91,8, fotodura 54,7 → 70,0 %; `-key` foto 74,0 → 81,3, fotodura 45,6 → 57,8 %; `-chord1` foto 67,0 → 73,4, fotodura 30,6 → 43,8 %; `-ink` tintafoto 83,4 → 91,6 %; bench-sys idéntico.
0.49: alteracións (armadura da cabeceira pegada á primeira nota, becuadros lidos como sostidos, bemoles partidos ao borrar liñas), medido sobre 0.48. f01–f20 notas: limpa 95,7 → 98,3 %, escáner 96,1 → 97,8 %, foto 93,1 → 95,1 %, curva 93,4 → 94,1 %, fotodura 76,8 → 78,1 %; `-struct` limpa 95,5 → 97,6, escáner 96,1 → 97,2, foto 91,2 → 92,5, curva 85,8 → 85,6 % (−1 nota); `-key` limpa 95,8 → 98,2, escáner 90,3 → 92,0 %; `-chord1` limpa 94,8 → 96,9, escáner 94,1 → 95,5 %; `-ink` tinta 95,7 → 98,3, tintafoto 92,2 → 93,7 %; bench-sys limpa 98,3 → 98,5, bit 95,7 → 96,0 %; estrutura idéntica. Comparar co motor anterior: `node -r old.js bench.js …` cun `old.js` que poña `OMR._accHdr=OMR._noHdrFix=OMR._natOld=OMR._noAccMerge=1`.

0.50 (fotos): f01–f20 notas fotodura 78,1 → 94,1 % (compases 75 → 100 %), foto 95,1 → 96,1, curva 94,1 → 96,2, limpa 98,3 → 98,8, escáner 97,8 → 98,3 %; `-struct` fotodura 55,1 → 62,7, curva 85,6 → 87,8, limpa 97,6 → 97,9 %, «sen cambio de armadura falso» +10 puntos en todos os tipos; `-key` curva 72,4 → 73,5 %; `-chord1` curva 89,6 → 92,0, limpa 96,9 → 97,9, fotodura 27,7 → 31,5 %; `-ink` tintafoto 93,7 → 94,9 %; bench-sys idéntico. `WHERE=1` lista tamén silencios que faltan, repeticións e o sentido dos puntillos. Motor anterior: `OMR._noLineOff=_noLineFit=_noWarpMerge=_noBarGap=_noKeyDrop=_noWideRest=_noFlagDot=1`.

0.51: `-chord1` foto 67,7 → 89,4 %, fotodura 31,5 → 66,6 % (compases 20 → 60 %); `-struct` fotodura 62,7 → 90,8 % (compases 70 → 100 %, repeticións 20 → 60 %), curva −2 notas (f03-curva, xa mal); f01–f20, `-key`, `-ink` e bench-sys idénticos. Motor anterior: `OMR._noBlobBar=_noRepDot=_noCPair=_noHeadReach=_gap2=1`.

0.52: cambios de armadura nas fotos (alteracións pegadas, barra dobre anulada por un becuadro cheo, cortesía). `-key` foto 82,0 → 95,6 %, fotodura 68,0 → 77,9 %, curva 72,4 → 94,5 %; `-struct` curva 88,2 → 95,1 %; f01–f20, `-chord1` e bench-sys idénticos. Motor anterior: `OMR._noKeySplit=_noThickDbl=_noKeyBar2=_noBlobNat=_noDblPair=1`.

0.53: fotos de lonxe (liña esvaída do pentagrama, sistema curto con barra de unión pegada, barras cortadas no medio). `-chord1` fotodura compases 70 → 100 %, notas 72,2 → 83,1 %; f01–f20 fotodura compases 95 → 100 %, notas 89,9 → 92,9 %; `-key` fotodura 64,1 → 67,5 %; `-struct`, bench-sys (`-sys`, `-sysp`) e o resto idénticos. Motor anterior: `OMR._noLine4=_noBarGap2=1`.

0.54: cambios de armadura (becuadro cheo/cortado, cortesía alén do final medido do pentagrama). `-key` escáner notas 92,2 → 97,0 % (compases 90 → 100 %), fotodura 70,1 → 77,9 % (compases 50 → 70 %, armaduras 40 → 60 %), curva 94,2 → 95,8 %; f01–f20, `-struct`, `-chord1` e bench-sys (`-sys`, `-sysp`) idénticos. Motor anterior: `OMR._noNatExt=_noBlobNat2=_noKeyPast=1`.

0.55: barra dobre xuntada nunha raia grosa (fotos de lonxe) cun bemol pegado. `-key` fotodura compases 60 → 90 %, armaduras 60 → 90 %, notas 66,3 → 85,9 %; f01–f20, `-struct`, `-chord1` e bench-sys (`-sys`) idénticos. Motor anterior: `OMR._noWideBar=1`.

0.56: repeticións nas fotos de lonxe (inicio ao comezo do sistema tomado polas cifras, fin ao final xuntado nunha mancha, puntos desprazados, fin de repetición + cambio de compás). `-struct` fotodura repeticións 50 → 100 %, estrutura 40 → 60 %, cambios 70 → 80 %, notas 92,9 → 92,7 % (−1); limpa 97,9 → 98,3, escáner 97,6 → 98,1, curva 94,6 → 94,9, foto 93,3 → 93,4 %; f01–f20, `-key`, `-chord1` e bench-sys (`-sys`) idénticos. Motor anterior: `OMR._noRepHdr=_noWideEnd=_noRepShift=_noBarDone=_noAccBar=_noKeyDrop2=1`.

0.57: barra dobre apertada (fotos de lonxe) antes dun cambio de armadura con becuadro lido como cabeza. `-key` fotodura notas 79,2 → 85,5 %, compases 70 → 80 %, armaduras 60 → 70 %, curva 94,7 → 95,1 %; f01–f20, `-struct`, `-chord1` e bench-sys (`-sys`) idénticos. Motor anterior: `OMR._noDblW=1`.

0.58: C/¢ dun cambio de compás tras unha barra de repetición lido como bemol (cambio de armadura falso). `-struct`: cambios de armadura falsos 1 → 0 en todos os tipos, cambios de compás limpa/escáner/foto/curva 90 → 100 %, fotodura 80 → 90 %, estrutura limpa/foto/curva 90 → 100 %, escáner 80 → 90 %, fotodura 30 → 40 %; notas idénticas; f01–f20, `-key`, `-chord1` e bench-sys (`-sys`) idénticos. Motor anterior: `OMR._noKeySym=1`.

0.59: bemol dun cambio de armadura partido ao borrar a liña (plica + barriga separadas). `-key` escáner armaduras 80 → 100 %, notas 97,2 → 97,9 %; curva armaduras 90 → 100 %, notas 95,9 → 96,5 %; f01–f20, `-struct`, `-chord1` e bench-sys (`-sys`) idénticos. Motor anterior: `OMR._noFlatJoin=1`.

0.60: barras esvaídas a anacos e plicas de acordes de brancas xuntadas (fotos de lonxe). `-chord1` fotodura compases 80 → 100 %, notas 69,9 → 81,4 %, acordes 68,3 → 73,1 %; f01–f20, `-key`, `-struct`, bench-sys (`-sys`, `-sysf` con foto e curva) idénticos. Motor anterior: `OMR._noBarDash=_noHollowBlob=1`.

0.61: becuadro borroso da cortesía (oco na raia dereita) lido como sostido. `-key` fotodura compases 80 → 90 %, armaduras 70 → 80 %, notas 88,0 → 90,8 %; f01–f20, `-struct`, `-chord1` e bench-sys (`-sys`) idénticos. Motor anterior: `OMR._noNatEdge=1`.

0.67: plica de acorde de brancas (`blobBar`, 0.60) só se a tinta toca a raia (≤ max(2; 0,15 esp.)). `fixtures-msp` (voz e piano de MuseScore): sistemas desiguais 2 → 0 (`bench-pdf.js` lista «SISTEMAS DESIGUAIS»); f01–f20, `-chord1`, bench-sys (`-sys`, `-sysp`) idénticos. Motor anterior: `OMR._noBlobTouch=1`.

0.70: bemol partido coa barriga pegada á plica abaixo da nota (`ownStem`). f01–f20 notas escáner 99,2 → 99,5 %, curva 96,8 → 96,9, foto 96,6 → 96,7, fotodura 93,6 → 93,8 %, limpa idéntica; `-key` escáner 98,8 → 99,1, curva 97,2 → 97,7 %; `-chord1` idéntico. Motor anterior: `OFF=_noOwnStem`.

0.71: alteración pegada á nota anterior (compoñente ancho cortado, `_noAccCut`). f01–f20 notas curva 96,9 → 97,2, foto 96,7 → 96,8, fotodura 93,8 → 93,9 %, limpa e escáner idénticas; `-chord1` curva 93,4 → 93,6, foto 91,3 → 91,5 %; `-key` idéntico. Motor anterior: `OFF=_noAccCut`.

0.73: silencio de negra ao comezo dun sistema tomado polo compás e silencio de negra lido de semicorchea nas fotos. f01–f20 notas limpa 99,8 → 99,9, escáner 99,6 → 99,7, foto 96,7 → 96,9, fotodura 95,3 → 95,5, curva 96,7 → 97,2 %; `-key` curva 98,2 → 98,4, fotodura 93,8 → 94,2 %; `-chord1` curva 93,9 → 94,1, fotodura 78,6 → 79,1 %; `-struct` curva 95,3 → 95,5, fotodura 92,5 → 93,3 %; bench-pdf (`-ms`, `-msp`) idéntico. Motor anterior: `OFF=_noRestHdr,_noRestRise`.

0.74: plica partida (dúas raias con tinta no medio) lida como barra dobre e plica engordada lida como barra ancha (fotos). f01–f20 foto notas 92,7 → 97,2 % (compases 95 → 100 %), fotodura 90,7 → 95,6 % (compases 95 → 100 %), mal lidos marcados 76,6 → 87,2 %; limpa, escáner, curva, `-key`, `-chord1`, `-struct` e bench-pdf (`-msp`) idénticos. Motor anterior: `OFF=_noDblGap,_noWideReach`.

0.75: anaco da 2.ª barra de unión pegado á 1.ª lido como cabeza (negra de máis ao final do grupo). f01–f20 notas foto 97,5 → 98,1, curva 95,5 → 95,6, fotodura 96,1 → 96,2 %; `-key` foto 95,9 → 96,5, curva 97,7 → 97,9, fotodura 93,8 → 94,0 %; limpa, escáner e `-chord1` idénticos. Motor anterior: `OFF=_noStubHead`.

0.76: redonda co bemol pegado (cabeza ancha recortada pola esquerda) e cabeza oca nun espazo sen aro ao borrar liñas. f01–f20 notas foto 97,9 → 98,3, curva 98,3 → 98,4, fotodura 96,2 → 96,4 %; `-key` foto 97,7 → 97,9 %; `-chord1` curva 81,6 → 82,1, foto 91,0 → 91,1 %; `-struct` foto 94,8 → 95,3, fotodura 78,5 → 78,7 %; bench-sys limpa 98,5 → 98,9, escáner 98,3 → 98,7, bit 95,8 → 96,6 %; limpa, escáner e bench-pdf (`-ms`, `-msp`) idénticos. `WHERE=1` lista tamén «nota-silencio». Motor anterior: `OFF=_noRingTrim,_noRingH`.

0.77: «cabeza» sen plica dentro dun sostido alto (cruce dos trazos) xa non anula a alteración. f01–f20 notas escáner 99,3 → 99,7, fotodura 95,9 → 96,6 %; `-key` foto 97,7 → 98,1, fotodura 94,5 → 95,4 %; `-chord1` foto 90,4 → 91,0, fotodura 86,4 → 86,6 %; `-struct` foto 95,1 → 95,3, fotodura 94,4 → 94,8 %; limpa, curva, bench-sys e bench-pdf (`-ms`, `-msp`) idénticos. Motor anterior: `OFF=_noAccHead`. `DEBUG=12` amosa os 12 compases (antes só 4).

0.78: barras perdidas nas fotos de lonxe (barra dobre xuntada nunha banda gris cun becuadro pegado; raia esvaída cun oco xunto a unha liña de fóra, enchido cos grises). `-key` fotodura notas 87,1 → 94,9 % (compases 90 → 100 %, armaduras 70 → 80 %); `-chord1` fotodura 77,2 → 83,5 % (compases 80 → 90 %); f01–f20, `-struct`, `-ink`, bench-sys (`-sys`) e bench-pdf (`-ms`, `-msp`) idénticos. Motor anterior: `OFF=_noJoinExt,_noBarGray`.

0.79: becuadro da cortesía pegado á barra dobre (foto de lonxe) lido como redonda entre a barra e a armadura. `-key` fotodura notas 95,1 → 97,9 % (compases 90 → 100 %); f01–f20, `-chord1`, `-struct`, bench-sys (`-sys`) e bench-pdf (`-ms`, `-msp`) idénticos. Motor anterior: `OFF=_noKeyHead`.

0.80: acordes apilados nas fotos (brancas cheas, plica abaixo, segunda plica falsa). `-chord1` fotodura notas 85,4 → 89,2 % (acordes 73,5 → 80,1 %), foto 91,5 → 92,5 %, escáner 97,2 → 97,4 %; `-chord` (CHORD=2, 10) fotodura 84,3 → 88,0 %, foto 90,6 → 91,3 %; f01–f20, `-key`, `-struct`, bench-sys (`-sys`; agora acepta `OFF=`) e bench-pdf (`-ms`, `-msp`) idénticos. Motor anterior: `OFF=_noHollowStack,_noStackStem,_noStem2Stack`.

0.81: acordes con cuarta sobre a terceira apilada (cabeza separada media cabeza tomada por trazo de sostido; plica engordada). `-chord1` fotodura notas 87,5 → 91,8 % (acordes 77,5 → 90,9 %), foto 93,2 → 94,1 % (90,5 → 92,4 %); limpa, escáner, curva, f01–f20, `-key`, `-struct`, bench-sys (`-sys`) e bench-pdf (`-ms`, `-msp`) idénticos. Motor anterior: `OFF=_noStackGap,_noStemNear`.

0.82: acordes de segunda (cabeza de riba coa plica arriba tomada por bemol; recorte da segunda co centro da xanela descentrado no escáner; cabeza desprazada ancha xuntada coa nota anterior). `-chord1` notas limpa 98,4 → 99,3 % (acordes 97,1 → 100 %), escáner 97,6 → 98,6 % (97,1 → 100 %), foto 93,4 → 95,3 %, curva 93,9 → 95,7 %, fotodura 91,8 → 92,9 %; f01–f20, `-key`, `-struct` e bench-pdf (`-ms`, `-msp`) idénticos. Motor anterior: `OFF=_noSecond`.

0.83: barra de fin de repetición a metade do pentagrama xuntada nunha mancha de > 0,7 espazos (fotos de lonxe). `-struct` fotodura notas 88,6 → 94,6 %, compases 90 → 100 %, repeticións 80 → 100 %, estrutura 50 → 70 %; f01–f20, `-chord1`, `-key`, bench-sys (`-sys`) e bench-pdf (`-ms`, `-msp`) idénticos. Motor anterior: `OFF=_noWideRep`.

0.84: cabeza con sostido á esquerda e plica abaixo (o oco sostido–plica pechado polas liñas enchía a fila: cabeza ancha de máis descartada e plica lida como barra). f01–f20 curva notas 95,6 → 98,3 % (compases 95 → 100 %), foto 97,9 → 98,1 %, mal lidos marcados 85,2 → 92,4 %; `-key` curva 98,2 → 98,8, foto 97,7 → 97,9 %; `-chord1` curva 96,3 → 96,5 %; limpa, escáner, fotodura, `-struct`, bench-sys (`-sys`) e bench-pdf (`-ms`, `-msp`) idénticos. Motor anterior: `OFF=_noHoleTrim`.
0.85: «cabeza» falsa no cruce da punta da plica coa barra de unión e a barra parcial (semicorchea solta nun grupo: 16+8, 8.+16), que coa regra de 0.48 (dúas cabezas unidas pola mesma plica en sentidos opostos) quitaba a cabeza de verdade se tiña menos confianza: agora quítase a que ten tinta seguida en horizontal ≥ 2 espazos a un lado (±0,6 espazos do centro; `beamy`). f01–f20 notas foto 98,6 → 98,9, curva 98,5 → 98,7, fotodura 96,8 → 96,9 % («figura 16→8» 11 → 6); `-struct` foto 95,3 → 96,6, fotodura 95,5 → 95,7 %; `-chord1` foto 95,8 → 96,5, curva 95,1 → 95,5 %; `-key` foto 97,5 → 97,7, curva 98,9 → 99,1 %; limpa, escáner e bench-pdf (`-ms`, `-msp`) idénticos. Motor anterior: `OFF=_noBeamKeep`. `WHERE=1` lista tamén os erros de figura.
0.86: silencios de corchea nas fotos (puntillo pegado con silencio ancho ou corte desprazado, silencio pegado á plica da nota seguinte, fío fino por riba). f01–f20 notas fotodura 96,9 → 97,5, curva 98,0 → 98,3 %, foto +1 nota; `-chord1` fotodura 90,4 → 91,3, foto 95,7 → 96,0, curva 96,0 → 96,3, escáner 98,4 → 98,6, limpa 99,3 → 99,5 %; `-key` fotodura 95,9 → 96,8, foto 98,2 → 98,4 %; `-struct` fotodura 94,4 → 94,8, foto 96,8 → 97,0 %; limpa e escáner das 20 e bench-pdf (`-ms`, `-msp`, `-ly`) idénticos. Motor anterior: `OFF=_noWide8,_noLeftFlag,_noRestSpike`.
0.88: becuadro cheo da cortesía (partido do veciño pegado) lido como bemol (fotos de lonxe). `-key` fotodura notas 93,1 → 95,8 %, compases 80 → 90 %, armaduras 80 → 90 %; f01–f20, `-chord1`, `-struct`, bench-sys (`-sys`) e bench-pdf (`-ms`, `-msp`) idénticos. Motor anterior: `OFF=_noBlobNat3`.
0.89: rabo de liña alén de `S.x1` pegado ao último bemol da cortesía (lido como silencio de corchea). `-key` (rexenerado) fotodura notas 92,6 → 97,3 %, compases 90 → 100 %, armaduras 70 → 80 %; f01–f20, `-chord1`, `-struct` e bench-sys (`-sys`) idénticos. Motor anterior: `OFF=_noLineTail`.
0.90: acordes de segunda nas fotos (cabeza de abaixo co centro baixo; mancha en diagonal coa plica abaixo; compañeira co centro corrixido). `-chord1` notas foto 95,5 → 96,3 % (acordes 93,6 → 96,5 %), fotodura 94,4 → 95,1 % (94,7 → 96,0 %), curva 95,8 → 96,0 % (92,4 → 92,9 %); limpa e escáner idénticos; f01–f20, `-key`, `-struct`, bench-sys (`-sys`) e bench-pdf (`-ms`, `-msp`) idénticos. Motor anterior: `OFF=_noSec2Dy,_noSec2H,_noSec2Y`.
0.91: unha alteración que cubría varias cabezas do acorde poñíase en todas → só na que cadra co seu centro. `bench.js` mide «acordes con alteracións ben» (e a métrica «alteración» compara coa nota da mesma altura do acorde). `-chord1` acordes con alteracións ben: limpa 95,4 → 100, escáner 95,3 → 100, foto 96,4 → 100, fotodura 95,2 → 99,4, curva 95,8 → 98,8 %; notas idénticas salvo curva −1 (f03 c.11, segunda a2–b2: o becuadro pasa á cabeza de riba; antes estaba nas dúas); f01–f20, `-key`, `-struct` e bench-pdf (`-msp`) idénticos. Motor anterior: `OFF=_noAccOne`.
0.92: rabo de liña ata 0,8 espazos antes de `S.x1` pegado ao último bemol da cortesía (páxina curvada). `-key` curva notas 94,0 → 98,8 %, compases 90 → 100 %, armaduras 90 → 100 %; f01–f20, `-chord1`, `-struct` e bench-pdf (`-ms`, `-msp`) idénticos. Motor anterior: `OFF=_noLineTail2`.
0.93: barra dobre xuntada nunha banda gris estreita (mídese coa tinta dos bordos se queda illada) e bemol gordo lido como becuadro despois dun bemol na cortesía (fotos de lonxe). `-key` fotodura notas 88,0 → 97,3 %, compases 80 → 100 %, armaduras 80 → 90 %; f01–f20, `-chord1`, `-struct`, bench-pdf (`-ms`, `-msp`) e bench-sys (`-sysp`) idénticos. Motor anterior: `OFF=_noWideExt,_noFlatAfter`.
0.94: bemol da armadura da cabeceira partido pola liña curvada (barriga a ≤ ½ espazo da plica). f01–f20 curva armadura e compás 95 → 100 %, notas 98,3 → 98,8 % (f20-curva 87 → 96 %); limpa, escáner, foto, fotodura, `-key`, `-chord1`, `-struct` e bench-pdf (`-ms`, `-msp`) idénticos; bench-sys bit notas 96,8 → 97,0 %. Motor anterior: `OFF=_noHdrFlat`.
0.95: `OMR._noFlagHole` (cabeza oca falsa no oco do corchete pechado pola liña, xunto á plica) e `OMR._noShortBar` (raia inicial recortada pola curvatura lida como clave de do). f01–f20 notas: foto 98,8 → 99,0, fotodura 97,6 → 97,9, curva 99,0 → 99,1 %; `-struct` fotodura 96,1 → 96,8 %; `-key` curva armaduras 90 → 100 %, notas 98,6 → 98,9 %; `-sysf` curva 95,2 → 95,9 %; limpa, escáner, `-chord1` e `-sys` idénticos (comparado con `/tmp` diff: saída do motor con e sen cada bandeira).

0.96: banda longa vertical (plica do bemol baixo a barra parcial) contada como barra (`longCut`). f01–f20 notas limpa 99,9 → 100, escáner 99,8 → 99,9, foto 99,2 → 99,6, curva 99,4 → 99,6, fotodura 97,8 → 97,9 % («figura 16→32» 5 → 0); `-chord1` foto 97,0 → 97,4, curva 96,2 → 96,7, fotodura 96,2 → 96,5 %; `-key` escáner 99,3 → 99,5, fotodura 92,8 → 93,3 %; `-struct` fotodura 97,6 → 97,8 %; bench-pdf (`-msp`) idéntico. Motor anterior: `OFF=_noLongBand`.

0.28: cambios de armadura. `KEYCH=1 LANG=C.UTF-8 node make-fixtures.js 10 fixtures-key` → cambio no compás 7 e volta á orixinal no 10 (comezo de sistema); a solución leva `keys`. O bench mide «armaduras» e, nas partituras sen cambios, «sen cambio de armadura falso». Estado: limpa 100 %, escáner 70 %, foto 40 %, fotodura 40 %, curva 30 %; f01–f20 sen cambios falsos e idénticas.

## Medir
```bash
node bench.js fixtures           # todo
node bench.js fixtures escaner   # só un tipo
DEBUG=1 node bench.js fixtures f02-limpa   # comparar compases
WHERE=1 node bench.js fixtures   # onde están os erros
node debug.js fixtures/f02-escaner.jpg saida.png   # imaxe co que ve o recoñecedor
```
Regra: un cambio no motor só se sube se non empeora **limpa** nin **escaner** (notas, armadura, compás, compases).

## Estado (0.18, 10 partituras)
| tipo | armadura | compás | notas |
|---|---|---|---|
| limpa | 100 % | 90 % | 96,5 % |
| escaner | 100 % | 90 % | 96,8 % (0.14: 89,2) |
| foto | 100 % | 60 % | 70,7 % (0.14: 19,6) |
| fotodura | 100 % | 30 % | 59,7 % (0.14: 19,8) |
| curva | 100 % | 70 % | 88,7 % (0.17: 0,4) |

Comprobado tamén con outras 10 partituras sen usar para axustar (`make-fixtures.js 20` → f11–f20): escaner 91,7 → 95,7 %, foto 13 → 64 %, fotodura 11 → 57 %, limpa igual.
Páxina curvada (0.18): `dewarp` segue cada pentagrama en franxas de ~3 espazos (polinomio suave por pentagrama, descartando franxas que se afastan), estira só en vertical e despois corrixe a inclinación das plicas e barras (`verticalShear`). Non se aplica se as liñas xa están rectas (desvío < 0,4 espazos): limpa, escaner e foto quedan idénticas. Validación f11–f20: curva 0 → 84,5 %, o resto igual.
O compás lese das cifras (0.19, `OMR.readTime`); se non se poden ler, dedúcese das figuras (a persoa confírmao antes de transcribir). Os modelos das cifras xéranse con `LANG=C.UTF-8 node make-digits.js` (precisa o servidor da app).

0.19 (20 partituras, f01–f20), compás correcto: limpa 85 → 100 %, escaner 85 → 100 %, foto 65 → 95 %, fotodura 35 → 90 %, curva 75 → 95 %; notas iguais ou algo mellor. Nova liña `estrutura` no resumo (compases, armadura, compás e clave á vez).

Que cambiou en 0.15: liñas de pentagrama grises/desenfocadas detectadas con media horizontal e contraste co papel de enriba e de embaixo (só se engaden se faltan moitas); xiro bilineal; pentagramas aínda que haxa unha «liña» falsa no medio; extremos do pentagrama aínda que as liñas estean entrecortadas; altura co centro da cabeza; bemoles só con barriga; clave partida ao borrar liñas.
Falta para o 80 % en foto: corcheas que se perden, altura −1 en fotos desenfocadas con liñas negras grosas, perspectiva/curvatura (as probas aínda non a levan).

### Partitura real (0.16): coro SATB de 4 páxinas (LilyPond, 5 bemoles, 6/8, letra, cifrado, dúas voces por pentagrama)
Estrutura 100 %: 16 pentagramas por páxina, 4 por sistema, claves sol / sol / sol 8 / fa, 5 bemoles nas 64 cabeceiras, 6/8 e os 92 compases. Compases que cadran en todas as voces: 0.15 → 0; 0.16 → 52 %; 0.17 → 87 % no navegador (12 marcados de 92) e 95 % coa imaxe de pdftoppm. Non se sube ao repositorio (dereitos da canción); para probar outra real, pasar o PDF a PNG con `pdftoppm -scale-to-x 2800 -scale-to-y -1 -gray -png obra.pdf p` e ler con `OMR.analyze` + `OMR.transcribe`.

0.65: PDF de editores con letra (petición de Antonio: «PDF súper limpo en 4/4 xerado desde un editor que non o le ben»). `QT_QPA_PLATFORM=offscreen python3 make-mscore.py 6 fixtures-ms` (voz con letra; `VERSES=2 PIANO=1 … fixtures-msp`: dúas estrofas e piano) xera MusicXML → PDF con MuseScore 3 (`apt-get install musescore3`); con LilyPond: `musicxml2ly` + `lilypond` (`fixtures-ly`). `LANG=C.UTF-8 node bench-pdf.js fixtures-ms` abre a app enteira en Playwright (pdf.js → OMR → confirmar → Crear) e mide compases, notas, letra (estrofas 1–2) e armaduras falsas; `VERB=2` lista os compases mal, `VERB=3` tamén a letra, `DUMP=dir` garda as páxinas tal como as ve a app. `bench.js` acepta `OFF=_noSlant,…` para desactivar regras e comparar. Estado: MuseScore notas 86,5 → 100 % (brancas e redondas perdidas, silencio tras a barra lido como bemol → armadura falsa), letra 0 → 98,7 %; voz e piano con 2 estrofas 98,2 → 99 %+, letra ~99 %; LilyPond notas 97,6 %, letra 77 % (LilyPond non debuxa o guión cando non cabe).
0.87: semicorchea + corchea baixo unha barra curta: a «cabeza» do cruce plica–barra xa non gaña á de verdade (`past`: a plica de verdade pasa ≥ 0,4 espazos alén da outra). f01–f20 «figura 16→8» 8 → 0, notas fotodura 97,3 → 97,6, foto 98,9 → 99,0, curva 98,9 → 99,0 %; `-struct` fotodura 96,6 → 97,4, foto 97,0 → 97,6, curva 97,8 → 97,9 %; `-key` foto 98,1 → 98,4, fotodura 91,7 → 91,9 %; `-chord1` fotodura 93,0 → 93,6 %; limpa, escáner e bench-pdf (`-ms`, `-msp`, `-ly`) idénticos. Motor anterior: `OFF=_noStemPast`.
0.97: branca/redonda co aro cortado ao borrar unha liña (sol5 baixo a posición da liña adicional do la5; mi4 co aro fino na 1.ª liña) → alto medido en `A.bn` + ocos (`ringB`). f01–f20 notas foto 98,8 → 99,2 % («falta nota h» 6 → 1); `-chord1` foto 97,4 → 97,6, curva 97,0 → 97,2 %; bench-sys escáner 98,4 → 98,7, bit 97,3 → 97,7 %; limpa, escáner, `-key`, `-struct`, bench-pdf (`-ms`, `-msp`) idénticos. Motor anterior: `OFF=_noRingBn`.
0.98: barra falsa dentro dunha armadura nova (dous becuadros pegados na foto de lonxe cruzan o pentagrama) → descartada se queda dentro do `keyBox` da barra anterior. `-key` fotodura notas 95,4 → 98,4 %, compases 90 → 100 % (f06 70 → 98 %); f01–f20, `-chord1`, `-struct`, bench-sys (`-sysp`) e bench-pdf (`-ms`, `-msp`) idénticos. Motor anterior: `OFF=_noKeyInBar`.
