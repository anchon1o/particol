# Particol · plan de traballo

Lenda: ⬜ pendente · 🟠 a medias · ✔️ feito · 🧪 feito, sen probar polo usuario · 🙋 decide Antonio

## 🗺️ Plan (orde de traballo)
1. ⬜ Revisión xeral: abrir a app con Playwright (390×844 e 1280×800), crear unha partitura SATB, escribir notas, letra, reproducir, abrir o atril; corrixir os erros de JavaScript e o que se vexa mal.
2. ⬜ Rendemento en obras longas: debuxar só os sistemas visibles (obra de proba de 200 compases).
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

## 📱 Para probar no móbil
- Atril: abrir un PDF, anotar co dedo, pasar páxina tocando os bordos.
- Atril compartido con dúas tabletas (código de 4 cifras).
- Micrófono: modo Escribir e Afinador.
