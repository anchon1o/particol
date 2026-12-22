#!/usr/bin/env python3
"""Partituras de proba «de editor» con letra: MusicXML → PDF con MuseScore 3 (e LilyPond se está).
Uso: python3 make-mscore.py N dir   (precisa mscore3; QT_QPA_PLATFORM=offscreen)
Crea dir/fNN.musicxml, dir/fNN.pdf e dir/fNN.json (solución: notas por compás con letra)."""
import sys, os, json, random, subprocess
VERSES = int(os.environ.get('VERSES', '1')); PIANO = os.environ.get('PIANO') == '1'

STEPS = 'CDEFGAB'
DUR = {'w': (16, 'whole'), 'h': (8, 'half'), 'q': (4, 'quarter'), '8': (2, 'eighth')}
WORDS = ['A-ve', 'Ma-ri-a', 'can-ta', 'o', 'mar', 'na', 'noi-te', 'de', 'lú-a', 'che-a', 'ven', 'a', 'ro-sa', 'bran-ca',
         'can-ción', 'pa-ra', 'ti', 'si-len-cio', 'can-te-mos', 'xun-tos', 'luz', 'del', 'al-ba', 'cla-ra', 'vi-da', 'flor', 'ver-de']

def rhythm(rng, m, last):
    if last: return ['w'] if rng.random() < .5 else ['h', 'h']
    pats = [['q', 'q', 'q', 'q'], ['h', 'q', 'q'], ['q', 'q', 'h'], ['8', '8', 'q', 'q', 'q'], ['q', '8', '8', 'h'],
            ['h', 'h'], ['q', 'q', '8', '8', 'q'], ['8', '8', '8', '8', 'h']]
    return rng.choice(pats)

def make(i, out, rng):
    nm = 12 + rng.randrange(5); key = rng.choice([0, 0, 1, -1, 2, -2])
    syl = []
    for w in (rng.choice(WORDS) for _ in range(400)):
        ps = w.split('-')
        for j, s in enumerate(ps):
            syl.append((s, 'single' if len(ps) == 1 else 'begin' if j == 0 else 'end' if j == len(ps) - 1 else 'middle'))
    k = 0; pos = rng.randrange(2, 7)  # diatónico desde E4
    sol = []; xml_m = []
    for m in range(nm):
        notes = []; body = []
        if m == 0:
            body.append(f'<attributes><divisions>4</divisions><key><fifths>{key}</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>')
        for d in rhythm(rng, m, m == nm - 1):
            if rng.random() < .08 and d in 'qh' and m < nm - 1:
                body.append(f'<note><rest/><duration>{DUR[d][0]}</duration><type>{DUR[d][1]}</type></note>'); notes.append({'rest': True, 'dur': d}); continue
            pos = max(-1, min(9, pos + rng.choice([-2, -1, -1, 0, 1, 1, 2])))
            dia = 4 * 7 + 2 + pos; step = STEPS[dia % 7]; octv = dia // 7
            s, typ = syl[k]; k += 1; ly = f'<lyric number="1"><syllabic>{typ}</syllabic><text>{s}</text></lyric>'
            nt = {'step': step, 'oct': octv, 'dur': d, 'lyric': s + ('-' if typ in ('begin', 'middle') else '')}
            if VERSES > 1:
                s2, typ2 = syl[k + 150]; ly += f'<lyric number="2"><syllabic>{typ2}</syllabic><text>{s2}</text></lyric>'; nt['lyric2'] = s2 + ('-' if typ2 in ('begin', 'middle') else '')
            body.append(f'<note><pitch><step>{step}</step><octave>{octv}</octave></pitch><duration>{DUR[d][0]}</duration><type>{DUR[d][1]}</type>{ly}</note>')
            notes.append(nt)
        if m == nm - 1: body.append('<barline location="right"><bar-style>light-heavy</bar-style></barline>')
        xml_m.append(f'<measure number="{m+1}">' + ''.join(body) + '</measure>'); sol.append(notes)
    pxml = ''
    if PIANO:
        pm = []
        for m in range(nm):
            b = '<attributes><divisions>4</divisions><key><fifths>%d</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' % key if m == 0 else ''
            r = rng.choice([['h', 'h'], ['q', 'q', 'q', 'q'], ['w']])
            for d in r:
                root = rng.randrange(0, 5)
                for j, iv in enumerate([0, 2, 4]):
                    dia = 4 * 7 + root + iv; b += f'<note>{"<chord/>" if j else ""}<pitch><step>{STEPS[dia%7]}</step><octave>{dia//7}</octave></pitch><duration>{DUR[d][0]}</duration><type>{DUR[d][1]}</type><staff>1</staff></note>'
            b += '<backup><duration>16</duration></backup>'
            for d in r:
                dia = 2 * 7 + rng.randrange(0, 7); b += f'<note><pitch><step>{STEPS[dia%7]}</step><octave>{dia//7}</octave></pitch><duration>{DUR[d][0]}</duration><type>{DUR[d][1]}</type><staff>2</staff></note>'
            if m == nm - 1: b += '<barline location="right"><bar-style>light-heavy</bar-style></barline>'
            pm.append(f'<measure number="{m+1}">{b}</measure>')
        pxml = '<part id="P2">' + ''.join(pm) + '</part>'
    xml = ('<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">'
           f'<score-partwise version="3.1"><work><work-title>Canción {i}</work-title></work><identification><creator type="composer">Proba</creator></identification>'
           '<part-list><score-part id="P1"><part-name>Voz</part-name></score-part>' + ('<score-part id="P2"><part-name>Piano</part-name></score-part>' if PIANO else '') + '</part-list><part id="P1">' + ''.join(xml_m) + '</part>' + pxml + '</score-partwise>')
    base = os.path.join(out, f'f{i:02d}')
    open(base + '.musicxml', 'w').write(xml)
    json.dump({'key': key, 'time': [4, 4], 'measures': sol}, open(base + '.json', 'w'), ensure_ascii=False)
    env = dict(os.environ, QT_QPA_PLATFORM='offscreen')
    subprocess.run(['mscore3', '-o', base + '.pdf', base + '.musicxml'], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)

if __name__ == '__main__':
    n = int(sys.argv[1]); out = sys.argv[2]; os.makedirs(out, exist_ok=True); rng = random.Random(7 + 10 * VERSES + (100 if PIANO else 0))
    for i in range(1, n + 1): make(i, out, rng); print('f%02d' % i, os.path.exists(os.path.join(out, 'f%02d.pdf' % i)))
