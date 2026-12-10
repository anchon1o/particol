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

## Estado (0.11)
Editor completo (voces 1–4, letra, barras, grupos irregulares, repeticións…), son con soundfonts, micrófono con detector YIN e afinador, importación MusicXML/MuseScore 3-4, exportación MusicXML/MIDI/PDF, nube con edición simultánea, idiomas, atril (PDF e .ptc, anotacións, biblioteca local, listas de repertorio, atril compartido por Realtime).
