# Particol · plan de traballo

Lenda: ⬜ pendente · 🟠 a medias · ✔️ feito · 🧪 feito, sen probar polo usuario · 🙋 decide Antonio

## 🗺️ Plan (orde de traballo)
0. ✔️ Escanear partituras v1 (0.14): foto, escaneado ou PDF → partitura editable, estrutura confirmada pola persoa, marcas de dúbida e panel co orixinal. Banco de probas en tests/omr.
0b. 🟠 OMR · fotos (0.15): liñas grises ou desenfocadas, luz desigual, xiro bilineal → «foto» de 19,6 % a 69,4 % de notas (escáner 89 → 96,5 %, limpa igual). Falta para o 80 %: corcheas que se perden, altura −1 en fotos borrosas con liñas negras grosas, perspectiva/curvatura (engadila a make-fixtures e medir).
0c. ⬜ OMR · varios pentagramas por sistema (coro SATB, piano con chave) e acordes: estender make-fixtures con modelos satb e piano; medir.
0d. ⬜ OMR · ligaduras, tresillos, compás C/¢, cambios de clave/armadura a metade, repeticións e casillas.
0e. 🙋 OMR · aprender das correccións da persoa (que se lle poida «explicar» un símbolo que non entende).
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
| 2026-12-11 | 0.15 🧪 | Escanear fotos: as liñas de pentagrama grises ou borrosas xa se atopan (antes moitas fotos daban «non atopei pentagramas»); notas ben lidas nas fotos de proba de 20 % a 69 %, e nos escaneados de 89 % a 96 %; menos bemoles inventados; claves de fa xa non se confunden ao borrar liñas |
| 2026-12-11 | 0.14 🧪 | Escanear partituras: foto, escaneado ou PDF → partitura editable no propio dispositivo; a persoa confirma pentagramas, claves, armadura e compás; notas dubidosas en laranxa, compases que non cadran sombreados; panel de revisión co anaco do orixinal, «Correcto», erro anterior/seguinte. Limpa 96,5 % de notas, escáner 89 % |
| 2026-12-11 | 0.13 🧪 | Obras longas: coro e piano de 200 compases pasa de 0,6 s a 0,07 s por clic no ordenador e de ~4 s a ~0,3 s nun móbil lento; só se debuxa o que se ve (debuxo idéntico ao anterior, comprobado trazo a trazo); a vista segue a nota seleccionada ao moverse coas frechas; número de compás por riba da chave do coro |
| 2026-12-11 | 0.12 🧪 | Revisión xeral: o diálogo «Nova partitura» xa cabe no móbil (antes non se vía «Crear»); nomes de instrumento medidos coa letra real (xa non se cortan); barra final do primeiro sistema visible; silencios grises que completan os compases a medio escribir (en negro ao imprimir); a letra xa non perde sílabas ao escribir rápido e Escape/tocar fóra gardan a sílaba (como MuseScore); aviso claro se a rede bloquea o motor de partituras; descargas máis compatibles con Safari e Firefox |

## 📱 Para probar no móbil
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
