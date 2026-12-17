# Particol · contexto do proxecto

Editor de partituras colaborativo no navegador, de Antonio ("by ancho"), docente de Linguaxe Musical, EAV e Coro no CMUS da Coruña. Uso principal: aula e coro.

## Técnica
- Unha soa páxina: `index.html` (≈420 KB) con todo o CSS e JS dentro. `config.js` ten a URL e a clave **anon** de Supabase (nunca a service_role).
- Bibliotecas por CDN: VexFlow 4.2.5, soundfont-player 0.12.0, JSZip 3.10.1, @supabase/supabase-js@2, PDF.js 3.11.174.
- Supabase: proxecto **cousas** (`ofupwqrzbtzykvnyocue`), táboas con prefixo `pc_` (`pc_scores`, `pc_members`, `pc_links`, `pc_versions`; funcións `pc_role`, `pc_join`). Esquema en `supabase/particol.sql`. Ese proxecto compárteo con outras apps (improapp, xogun…): non tocar táboas doutros prefixos.
- Despregue: Vercel desde a rama `main` (estático, sen build).
- Formato propio: **.ptc** (JSON, `format:'ptc'`). Os `.noa` antigos deben seguir abríndose.
- Constante `APP_VERSION` (módulo de informe de erros): subila en cada cambio.

## Regras do usuario
- Interface en **galego por defecto**; castelán, català e euskara en Axustes (globo). Os textos do código están en castelán e tradúcense coa táboa `I18N_SRC` (formato `castelán|galego|català|euskara`); todo texto novo leva a súa liña alí.
- En galego: "a aula" (feminino), "gol".
- Menos texto, máis iconas. Móbil de pantalla baixa: o importante sen scroll.
- Notación correcta: silencio de redonda colgado da 4.ª liña, o de blanca sobre a 3.ª; barras segundo o compás; o comportamento de grupos irregulares e agrupacións segue o manual de MuseScore.
- En Supabase só texto lixeiro: nada de audio nin PDF. Os PDF do atril quedan no dispositivo (IndexedDB).
- Cambios pequenos e probables; o usuario proba no móbil e manda o «informe de erros» (aviso vermello ⚠).

## Decisións de notación e edición
- Compás C e ¢: `timeSig`/`meas[m].time` levan `sym:'C'` (só con 4/4) ou `sym:'C|'` (só con 2/2); `tsSym`, `tsVF` (texto para VexFlow), `tsTxt` (C/¢ na interface). Cambiar as cifras quita o símbolo. MusicXML `<time symbol="common|cut">`; MuseScore `TimeSig/subtype` 1 = C, 2 = ¢.
- Os compases a medio escribir amósanse completados con silencios (grises no editor, `_ph`, negros ao imprimir); non se gardan nin soan. Cada silencio empeza nunha parte do seu tamaño; en 6/8, 9/8… negra con puntillo; en 3/4 sen silencio de branca.
- Letra como MuseScore: espazo ou guión avanza; Escape e tocar fóra gardan a sílaba e saen.

## Debuxo
- VexFlow 4.2.5: os saltos e sinais van con `stave.setRepetitionType` (non existen `setRepetitionTypeLeft/Right`); o segno debúxase cun `drawSignoFixed` propio porque o de VexFlow sae diminuto e fóra do debuxo do sistema.
- No editor só se debuxan os sistemas visibles (máis ~⅓ de pantalla) e os que teñen a selección (`LZ`, `lazyFill`, `lazyDraw`); o resto, ao desprazarse e en `requestIdleCallback`. Imprimir, PDF, captura e atril debuxan todo.
- As ligaduras de unión e as metades que cruzan de sistema calcúlanse desde a partitura (`stepPos`/`noteAt`), non da orde de debuxo; `state.seq` ten todas as notas na orde da partitura (`seqEntry`, `state.idx`). Calquera cambio no debuxo debe dar a mesma «pegada» de trazos debuxando en orde aleatoria.
- Ao engadir comentarios nunha liña de código que continúa, usar /* */ e non //.

## Escanear partituras (OMR)
- Prioridade de Antonio para fotos: 1) endereitar ben (xiro, perspectiva, páxina curvada de libro); 2) estrutura (pentagramas por sistema, compases por sistema, compás e pulsos) con dúbidas localizadas por compás; 3) anotacións a cor (a persoa decide se se aplican ou se omiten); 4) armadura; 5) notas e figuras. Cunha estrutura clara, o que falte ou dubide pódese marcar para corrixir.
- Motor en `omr.js` (JS puro, sen servidores: a imaxe non sae do dispositivo; cárgase só ao escanear). Etapas: binarización adaptativa → xiro → métricas (grosor/espazo) → pentagramas → borrar liñas → cabeceira (clave, armadura, compás) → barras → cabezas (cheas/ocos), plicas, barras de unión, puntillos, alteracións, silencios → compases.
- A estrutura confírmaa a persoa (pentagramas por sistema, claves, armadura, compás) antes de transcribir; a clave e a armadura vótanse entre sistemas; 3/4 vs 6/8 pola agrupación das corcheas.
- No .ptc: `n.omr=1` (nota dubidosa, laranxa), `P.meas[m].omr=1` (compás que non cadra), `P.scan.boxes` (onde está cada compás no orixinal). A imaxe orixinal só se garda na sesión (memoria), non na nube.
- Curvatura e perspectiva: seguir as liñas (curvas y(x)) e endereitar só en vertical por pentagrama; non ler en curvo por todo o motor (habería que cambiar cada sitio que usa S.top/S.bot/sp) nin modelar a páxina en 3D.
- 0.18: `dewarp` (despois do xiro): `traceStaves` atopa pentagramas en franxas verticais de ~3 espazos (peite de 5 liñas con pendente) e ségueos franxa a franxa; curva polinómica (grao ≤3) por pentagrama; se o desvío é < 0,4 espazos non se toca a imaxe. Estírase só en vertical (os extremos de cada pentagrama van ás súas alturas medias) e despois `verticalShear` corrixe a inclinación das verticais cun cizallamento horizontal (o xiro medido con liñas curvas non é o da foto). `A.warp` indica que se endereitou; o panel de revisión xa amosa a imaxe endereitada.
- Liñas de pentagrama débiles (fotos): `binarize` busca tramos horizontais máis escuros ca o papel de enriba e de embaixo (media horizontal, contraste ∝ luz) e só os engade se faltan >15 % (as páxinas ben impresas quedan iguais); `b.lines` garda eses indicios para medir os extremos do pentagrama. Xiro bilineal.
- Coro e piano: chave/corchete do sistema ignorado na cabeceira; `treble8` = sol con 8 (tenor: parte con `oct:-1`); 4 pentagramas sol/sol/sol8/fa → partes de voz SATB; dúas voces nun pentagrama sepáranse polas plicas (arriba → `measures`, abaixo → `measures2`); redonda soa = compás enteiro (baleiro). Os PDF ábrense a ~2800 px de ancho (escala ata ×5).
- 0.17: `removeArcs` borra ligaduras e reguladores (trazos finos e longos) en `s` e `bn` (imaxe con liñas sen ligaduras) e garda `A.arcs` → `tie` nas notas; cabezas con dúas plicas (`stem2`/`dur2`) van ás dúas voces; `fixDot` pon o puntillo que falta se só hai unha figura posible. Do PDF lense con PDF.js o título, autores, tempo e nomes (`scanMeta`); `guessInsts` decide o instrumento de cada pentagrama polos nomes (gl/es/ca/eu/en/it/de) ou polas claves.
- 0.19: compás lido das cifras (`OMR.readTime`: cada metade do compás → cifras recortadas → modelo máis próximo nunha grade 10×14 entre as fontes Bravura/Gonville/Petaluma, táboa `DIGITS` xerada con `tests/omr/make-digits.js`); votado entre pentagramas; se non se le con seguridade non se adiviña e úsase o deducido das figuras. `transcribe` devolve `timeSrc` ('cifras'|'figuras'|'conf').
- 0.20: `readSym` (C → 4/4, ¢ → 2/2) cos modelos `C`/`c` de `DIGITS`; a clave de do (barra grosa + resto) xúntase antes de buscar o compás; un «compás» ilexible que é unha barra enteira descártase. `readStaff` dá a cada barra `kind` (single|double|final|start|thick), `rep` ('e' puntos á esquerda, 's' á dereita; só en barras con raia grosa, dous puntos redondos á mesma x) e `time` (cifras ou C/¢ xusto despois); cada compás leva `bl`/`br`. `transcribe` devolve `times` {compás:[n,d]}, `reps` {compás:'s'|'e'|'se'} e `why` {compás:'sum'|'bars'}; en Particol → `meas[m].time`, `meas[m].rep`, `meas[m].omrWhy` (motivo no panel de revisión).
- 0.22: `T.conf` (0–1 por compás; `CONF_LOW`=0,6 marca os que cadran con moitas dúbidas, `why`='doubt') → `meas[m].omrC` (%). `findVoltas` (raia fina por riba do pentagrama superior do sistema, con gancho que non chega ao pentagrama) → `T.voltas`; numeración pola cifra lida ou pola orde. `OMR.readJumps(pages,T)` le D.C./D.S./Fine/To Coda/Coda/Segno do texto do PDF (`A.text`) e asígnaos ao compás polo recadro máis próximo.
- 0.23: `findMarks` busca segno e coda por riba do pentagrama superior de cada sistema (imaxe `A.b`, 1,6–4,6 espazos, modelos 10×14 da táboa `MARKS` xerada con `tests/omr/make-marks.js`; rexéitase se se parece máis a unha cifra) → `T.marks` {compás:'segno'|'coda'} → `meas[m].mark`. `readJumps` tamén recoñece os glifos SMuFL (U+E047/E048) e Unicode (𝄋 𝄌) no texto do PDF. Unha «barra» dentro das cifras dun cambio de compás descártase.
- 0.24: `findWords` le os textos de salto nas imaxes: compoñentes de ≤2,4 espazos por riba do pentagrama superior (1/4–6,5 espazos, sen os recadros do segno/coda) xúntanse en liñas; cada liña compárase enteira (grade 6×24, correlación + proporción) cos modelos da táboa `WORDS` (`tests/omr/make-words.js`: 4 fontes; clave '-' = textos que non son saltos). «D.C. al», «D.S. al» e «To» só valen seguidos do glifo da coda (como os debuxa VexFlow) e ese glifo deixa de ser o sinal Coda. `T.jumps` {compás: dc|ds|dcfine|dsfine|dccoda|dscoda|fine|tocoda} (o salto vai ao compás baixo o 80 % do texto); en Particol → `meas[m].jump`; o texto do PDF (`readJumps`) manda sobre o lido na imaxe.
- 0.25: anotacións a cor. `OMR.colorInk(rgba,w,h)` iguala a cor do papel (grade de bloques ~1/24 da páxina) e marca os píxeles con croma alto (≥55 e ≥30 % do brillo); zonas por celas de 8 px (fóra as pequenas). `OMR.inkGray(rgba,w,h,mode)`: 'omit' pon o gris do papel (non 255: un branco puro nunha foto crea tinta falsa ao binarizar); se o píxel é moito máis escuro ca a súa zona (barra ou liña baixo o bolígrafo) ou a zona é marcador (chea e clara, `z.hl`), queda a canle máis clara, para non cortar liñas. `OMR.analyze(g,{ink:mask})` leva a máscara polos mesmos cambios (escala, xiro, `dewarp`, cizallamento) → `A.ink`; `OMR.inkMeasures` reparte cada zona entre compases (≥20 %). En Particol: elección global Omitir/Ler na confirmación (volve ler as páxinas), `meas[m].ink` (+ `omrWhy:'ink'` se só está marcado por iso), `P.scan.ink` = modo; panel de revisión con velo maxenta. O lapis gris non se separa.
- Maquetación: `P.layout.gap` (entre pentagramas), `sgap` (entre sistemas), `bars` (auto|group|system|staff). Unión entre pentagramas: `p.brace` (chave) ou `p.link` (bracket|square|line|''); sen ningún `link` definido, comportamento antigo (chave no piano e corchete no resto).
- Banco de probas e instrucións en `tests/omr/README.md`. Validar tamén con f11–f20 (`make-fixtures.js 20`) para non axustar en exceso. Non subir cambios do motor que empeoren limpa ou escaner.

## Probas
- Os CDN poden estar bloqueados no contorno de probas: instalar as mesmas versións con npm e servilas con `page.route`; servir a app por http (non file://) e lanzar node con `LANG=C.UTF-8` (sen iso as descargas con acentos chámanse «download»).

## Estado (0.25)
Editor completo (voces 1–4, letra, barras, grupos irregulares, repeticións…), son con soundfonts, micrófono con detector YIN e afinador, importación MusicXML/MuseScore 3-4, exportación MusicXML/MIDI/PDF, nube con edición simultánea, idiomas, atril (PDF e .ptc, anotacións, biblioteca local, listas de repertorio, atril compartido por Realtime).
