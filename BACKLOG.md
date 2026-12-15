# Particol · plan de traballo

Lenda: ⬜ pendente · 🟠 a medias · ✔️ feito · 🧪 feito, sen probar polo usuario · 🙋 decide Antonio

## 🗺️ Plan (orde de traballo)
0. ✔️ Escanear partituras v1 (0.14): foto, escaneado ou PDF → partitura editable, estrutura confirmada pola persoa, marcas de dúbida e panel co orixinal. Banco de probas en tests/omr.
Antonio (2026-12-15): seguir primeiro con 0c (grao de confianza por compás) e 0h (casillas 1.ª/2.ª, D.C./D.S./Coda); despois o resto.
Orde de traballo do OMR que pediu Antonio (2026-12-11): 1) endereitar; 2) estrutura (sistemas, compases, compás e pulsos) con dúbidas localizadas; 3) anotacións a cor; 4) armadura; 5) notas e figuras.
0b. ✔️ OMR · endereitar a foto. Feito (0.15): xiro, liñas grises ou borrosas, luz desigual. 0.18: perspectiva e páxina curvada (fotos de proba «curva»: notas 0 % → 89 %). Pendente de ver con fotos reais de Antonio (páxina dobrada polo medio, lombo moi marcado). Camiño seguido para a curvatura, polo camiño práctico (decidido con Antonio): nada de modelo 3D da páxina nin homografía. (1) Seguir cada liña do pentagrama en franxas verticais estreitas → cada liña é unha curva y(x); isto tamén atopa pentagramas que hoxe se perden porque a proxección horizontal só ve liñas rectas. (2) «Estirar» só en vertical, columna a columna e pentagrama a pentagrama, para que as cinco liñas queden rectas e co mesmo espazo; o resto do motor queda igual. Engadir perspectiva e curvatura a make-fixtures e medir.
0c. ✔️ OMR · estrutura primeiro: cantos pentagramas ten cada sistema (chaves/corchetes, raia inicial), cantos compases hai en cada sistema (barras, dobres, finais, repeticións), compás lido das cifras (non deducido das figuras) e pulsos de cada compás. Cada compás cun grao de confianza; as dúbidas (manchas, inicio/fin de compás, barras dubidosas) marcadas para que a persoa saiba onde corrixir. Medir «estrutura correcta» á parte das notas.
   0.19: o compás xa se le das cifras (modelos 0–9 das fontes Bravura, Gonville e Petaluma; números de dúas cifras como 12/8) e vótase entre pentagramas; só se as cifras non se len ben (borrosas, dubidosas) se deduce das figuras, e a revisión di cal das dúas foi. Compás correcto en 20 partituras de proba: limpa 85 → 100 %, escáner 85 → 100 %, foto 65 → 95 %, foto dura 35 → 90 %, curva 75 → 95 % (2/2 xa non sae 4/4; 6/8 xa non sae 3/4). Métrica «estrutura» en bench.js. 0.20 (a petición de Antonio): clave de do xa non se confunde co compás; C e ¢; cambios de compás a metade (despois dunha barra ou ao comezo dun sistema); tipo de barra (simple, dobre, final, grosa) e puntos de repetición → `rep` 's'/'e'; motivo de cada compás marcado («non cadra» ou «as barras non coinciden entre pentagramas»). Banco novo `STRUCT=1 node make-fixtures.js 10 fixtures-struct` (C/¢, repetición 5–8, cambio de compás no 9): estrutura completa limpa, escáner e curva 100 %, foto 80 %, foto dura 10 % (os puntos de repetición borrosos pérdense: repeticións 50 %). 0.22: confianza de cada compás (cadra?, notas dubidosas, nada lido, barras que non coinciden) → `T.conf`, % de cor no panel de revisión; os compases que cadran pero con confianza < 60 % márcanse («Cadra, pero con moitas notas dubidosas»). Nas 20 partituras: confianza media 99 % nos compases ben lidos e 52 % nos mal lidos; mal lidos marcados 69,5 → 71,4 % con só un 1 % de falsas alarmas. Pendente para máis adiante: chaves/corchetes e probar con coro real (motivo «barras»); barras perdidas en fotos moi borrosas.
0h. 🟠 OMR · repeticións e casillas. 0.20: barras de inicio e fin de repetición. 0.22: casillas 1.ª/2.ª nas imaxes (raia fina con gancho por riba do pentagrama; número lido ou pola orde despois do fin de repetición) e D.C., D.S., Fine, To Coda, Coda e Segno desde o texto do PDF (`OMR.readJumps`); comprobado imprimindo unha partitura de Particol a PDF e escaneándoa. 0.23: segno e coda tamén en fotos e escaneados (glifos comparados cos modelos das fontes Bravura/Gonville/Petaluma, `findMarks`) e nos PDF que os levan como glifo no texto; as cifras borrosas dun cambio de compás xa non se len como barra (foto: estrutura 70 → 100 %, notas 65 → 73 %). Falta: textos D.C./D.S./Fine/To Coda en fotos (habería que recoñecer letras).
0d. ⬜ OMR · anotacións a cor: separar a tinta de cor (lapis, bolígrafo vermello/azul…) da impresa; amosalas aparte e que a persoa decida se son correccións a aplicar ou anotacións a omitir.
0e. ⬜ OMR · armadura (votada por sistemas, cambios a metade).
0f. ⬜ OMR · notas e figuras: corcheas perdidas, altura −1 en fotos borrosas, ligaduras, tresillos, C/¢.
0g. 🟠 OMR · varios pentagramas por sistema e acordes. Feito en 0.16 cunha partitura real de Antonio (Snowman SATB, 4 páxinas): pentagramas cruzados por ligaduras longas, chave de sistema, clave de fa partida, sol 8 (tenor → partes Soprano/Contralto/Tenor/Baixo), acordes de terceira con brancas, dúas voces por plicas (measures2), redonda = compás enteiro, armadura validada pola posición de cada alteración. Estrutura 100 %; ~52 % dos compases cadran enteiros en todas as voces. Falta: modelos satb e piano en make-fixtures para medir; puntillos en acordes; brancas que tocan unha ligadura; voces cruzadas.
   0.17 (Snowman de Antonio, a petición súa): ligaduras borradas antes de ler as notas e marcadas como ligaduras de unión (tie) se unen a mesma altura; cabezas compartidas por dúas voces (plica arriba e abaixo) en ambas voces; corchete de corchea coa plica abaixo xa non parece unha branca; puntillo perdido reparado por cálculo (en laranxa); restos de ligadura non son silencios. Compases marcados: 80 → 12 de 92 no navegador. Falta: figura da voz de arriba nunha cabeza compartida cando unha ligadura de expresión pasa pola punta da plica; acordes de segunda (cabezas desprazadas).
   Ideas: (a) PDF vectorial: as figuras van como glifos de fonte musical (Emmentaler/Bravura) → lelas directamente do PDF en vez da imaxe; (b) importar a letra (texto do PDF debaixo de cada pentagrama, aliñada coas notas por x) e o cifrado (Db, Ebm…) que xa se ve no texto do PDF.
0i. 🙋 OMR · aprender das correccións da persoa (que se lle poida «explicar» un símbolo que non entende).
1. ✔️ Revisión xeral (0.12): diálogos no móbil, nomes de instrumento, barra final, silencios de recheo, letra, aviso sen motor, descargas.
2. ✔️ Rendemento en obras longas (0.13): só se debuxan os sistemas visibles; o resto ao desprazarse e nos ratos libres.
3. ⬜ Cantar con ritmo: detectar inicio e duración de cada nota co metrónomo de fondo e escribir figuras cuantizadas; reproducir o cantado. Recomendar sílaba «da».
4. ⬜ Modo ensaio de coro: resaltar a voz propia, seguir a reprodución e avaliar afinación nota a nota co micrófono.
5. ⬜ Comentarios ancorados a compases (táboa `pc_comments`, SQL idempotente en supabase/).
6. ⬜ Modo aula: copia por alumno, entrega e corrección.
7. ⬜ Partes enlazadas editables e vista transportada/en Do.
8. ⬜ Gravado: evitar choques automaticamente e arrastrar elementos.
9. ⬜ Xerador de ditados e lecturas para LM e EAV.
10. 🙋 Recoñecemento de PDF (OMR) con revisión asistida (precisa servidor).
11. 🙋 Banco de sons lixeiro propio (.sf3) e aloxamento.
12. ⬜ Notación neumática (gregoriana).
13. ⬜ Exportar a MuseScore (.mscz).

## ✔️ Feito
| Data | Versión | Que |
|---|---|---|
| 2026-10-10 | 0.9.1 | Silencio de redonda colgado da 4.ª liña |
| 2026-10-11 | 0.10 | Formato .ptc; atril con PDF, anotacións e paso de páxina |
| 2026-10-11 | 0.11 | Biblioteca local, listas de repertorio, atril compartido |
| 2026-12-15 | 0.23 🧪 | Escanear: o segno 𝄋 e a coda 𝄌 lense tamén das fotos e escaneados (antes só do texto dos PDF) e saen no resumo da estrutura; nas fotos, as cifras dun cambio de compás despois dunha repetición xa non se confunden cunha barra (compás de máis). Partituras de proba con repeticións, casillas, segno e coda: sinais limpa/escáner 100 %, foto 70 → 100 %, estrutura en foto 70 → 100 %; sen falsos segnos nas outras 20 |
| 2026-12-15 | 0.22 🧪 | Particol xa debuxa «Fine», «D.C./D.S. al…», «To Coda», «Coda» e o segno (antes non saían na partitura nin ao imprimir: erro dunha chamada a VexFlow). Escanear: casillas 1.ª e 2.ª; D.C., D.S., Fine e Coda lidos do texto dos PDF; porcentaxe de confianza de cada compás no panel de revisión e marca nos que cadran pero con moitas dúbidas |
| 2026-12-15 | 0.21 🧪 | Compás C (compasillo) e ¢ (partido) en Particol: elíxense en «Nova partitura» e no diálogo do compás (C → 4/4, ¢ → 2/2; ao cambiar as cifras quítase o símbolo), débuxanse na partitura, saen e entran en MusicXML (`symbol="common"/"cut"`), ábrense de MuseScore e o escaneado mantenos |
| 2026-12-15 | 0.20 🧪 | Escanear: le C e ¢, os cambios de compás a metade da obra e as barras de repetición (pasan á partitura e soan); a clave de do xa non estraga o compás (notas en fotos de proba 70,7 → 79,4 %); a revisión di por que está marcado cada compás e o resumo da estrutura amosa cambios de compás e repeticións |
| 2026-12-14 | 0.19 🧪 | Escanear: o compás lese das cifras impresas (antes adiviñábase polas figuras e fallaba moito en fotos: 2/2 saía 4/4, 6/8 saía 3/4). Acerto do compás nas 20 partituras de proba: foto 65 → 95 %, foto dura 35 → 90 %, limpa e escáner 100 %. Na revisión da estrutura indícase «Compás lido das cifras» ou un aviso para comprobalo |
| 2026-12-12 | 0.18 🧪 | Escanear fotos de libro: a páxina curvada cara ao lombo e a foto tirada en perspectiva endereítanse antes de ler (cada pentagrama séguese en franxas e estírase só en vertical; despois enderéitanse plicas e barras). Nas fotos de proba curvadas as notas ben lidas pasan de 0 % a 89 % e os compases de 0 a 10 de 10; os escaneados e PDF non cambian. Aviso «Páxina curvada: endereitada» ao revisar a estrutura |
| 2026-12-12 | 0.17 🧪 | Escanear coro: título, autores, tempo e nomes das voces lidos do texto do PDF; modelo de formación (SATB, SATB e piano, voz e piano…) e instrumento por pentagrama ao confirmar; dúas voces nun pentagrama e cabezas compartidas; ligaduras de unión. Maquetación: espazo entre pentagramas e entre sistemas, barras de compás separadas / unidas no piano / en cada grupo / en todo o sistema; Instrumentos: chave, corchete, subcorchete ou liña entre pentagramas. Tempo por defecto 60 en 6/8 |
| 2026-12-12 | 0.16 🧪 | Escanear coro SATB real (Snowman): estrutura 100 % (sol, sol, sol 8, fa; 5 bemoles; 6/8; 92 compases) |
| 2026-12-11 | 0.15 🧪 | Escanear fotos: as liñas de pentagrama grises ou borrosas xa se atopan (antes moitas fotos daban «non atopei pentagramas»); notas ben lidas nas fotos de proba de 20 % a 69 %, e nos escaneados de 89 % a 96 %; menos bemoles inventados; claves de fa xa non se confunden ao borrar liñas |
| 2026-12-11 | 0.14 🧪 | Escanear partituras: foto, escaneado ou PDF → partitura editable no propio dispositivo; a persoa confirma pentagramas, claves, armadura e compás; notas dubidosas en laranxa, compases que non cadran sombreados; panel de revisión co anaco do orixinal, «Correcto», erro anterior/seguinte. Limpa 96,5 % de notas, escáner 89 % |
| 2026-12-11 | 0.13 🧪 | Obras longas: coro e piano de 200 compases pasa de 0,6 s a 0,07 s por clic no ordenador e de ~4 s a ~0,3 s nun móbil lento; só se debuxa o que se ve (debuxo idéntico ao anterior, comprobado trazo a trazo); a vista segue a nota seleccionada ao moverse coas frechas; número de compás por riba da chave do coro |
| 2026-12-11 | 0.12 🧪 | Revisión xeral: o diálogo «Nova partitura» xa cabe no móbil (antes non se vía «Crear»); nomes de instrumento medidos coa letra real (xa non se cortan); barra final do primeiro sistema visible; silencios grises que completan os compases a medio escribir (en negro ao imprimir); a letra xa non perde sílabas ao escribir rápido e Escape/tocar fóra gardan a sílaba (como MuseScore); aviso claro se a rede bloquea o motor de partituras; descargas máis compatibles con Safari e Firefox |

## 📱 Para probar no móbil
- Escanear unha foto ou escaneado dunha partitura con segno 𝄋 e coda 𝄌: o resumo da revisión debe dicir «𝄋 c. · 𝄌 c.» e a partitura creada levalos no compás correcto.
- Abrir unha partitura con D.C. al Fine, Fine, Coda ou segno (ou poñelos no diálogo do compás): agora deben verse na partitura e ao imprimir.
- Escanear un PDF con casillas 1.ª/2.ª e D.C./Fine: deben pasar á partitura; no panel de revisión, cada compás amosa a súa confianza (%).
- Nova partitura → Compás → C (ou ¢): debe debuxarse o símbolo; no diálogo dun compás pódese pór ¢ a metade da obra.
- Escanear unha partitura con repeticións e un cambio de compás (ou con C/¢): o resumo da revisión debe dicilos e a partitura creada levar as barras de repetición e o novo compás.
- Escanear unha partitura en 2/2, 6/8 ou 3/8 (foto ou PDF): na revisión da estrutura debe saír «🔢 Compás lido das cifras» co compás correcto.
- Escanear unha foto dun libro ou caderno aberto (páxina curvada cara ao lombo, sen aplanar): debe saír «Páxina curvada: endereitada» e no panel de revisión as liñas verse rectas.
- Escanear o PDF de Snowman: título, autores, tempo e voces deben saír sos; revisar os ~12 compases marcados.
- Maquetación → barras de compás «unidas en todo o sistema» e espazo entre pentagramas; Instrumentos → tipo de chave en cada pentagrama.
- Escanear con foto do móbil unha partitura con liñas de pentagrama grises (p. ex. un PDF de Particol ou MuseScore impreso), con luz normal de casa: debe atopar todos os pentagramas e a maioría das notas.
- Escanear: «Nova partitura» → «Escanear partitura» → facer foto a unha partitura impresa (páxina enteira, recta, boa luz); confirmar estrutura e revisar co panel.
- Escanear un PDF dunha partitura (ex. un PDF exportado de MuseScore).
- Obra longa (p. ex. 150–200 compases de coro): escribir e desprazarse rápido; os sistemas deben aparecer sen ocos nin saltos.
- Moverse coas frechas ata saír da pantalla: a vista debe seguir a nota.
- Nova partitura no móbil: ver o botón «Crear» e crear un coro SATB (nomes completos á esquerda).
- Escribir media parte dun compás: deben aparecer silencios grises no oco; tocar neles escribe a nota alí.
- Letra: escribir «A-ve Ma-ri-a» rápido co teclado do móbil e saír tocando fóra; non se debe perder nada.
- Atril: abrir un PDF, anotar co dedo, pasar páxina tocando os bordos.
- Atril compartido con dúas tabletas (código de 4 cifras).
- Micrófono: modo Escribir e Afinador.
