\version "2.24.3"
% automatically converted by musicxml2ly from ../fixtures-ms/f02.musicxml
\pointAndClickOff

\header {
    title =  "Canción 2"
    composer =  Proba
    }

\layout {
    \context { \Score
        autoBeaming = ##f
        }
    }
PartPOneVoiceOne =  \relative b' {
    \clef "treble" \numericTimeSignature\time 4/4 \key c \major | % 1
    b4 d8 d8 e2 | % 2
    f4 g8 f8 d2 | % 3
    b4 g4 b2 | % 4
    d4 c8 c8 r2 | % 5
    b4 g4 f8 e8 d4 | % 6
    e8 g8 g4 f4 a4 | % 7
    f4 r4 g4 a4 | % 8
    a8 c8 d8 f8 g2 | % 9
    f4 g8 g8 g2 | \barNumberCheck #10
    g2 e2 | % 11
    c4 e8 f8 e2 | % 12
    c8 b8 g4 f4 g4 | % 13
    f2 e2 | % 14
    e1 \bar "|."
    }

PartPOneVoiceOneLyricsOne =  \lyricmode {\set ignoreMelismata = ##t flor
    cla -- ra ro -- sa can -- "ción" ro -- sa cla -- ra can -- ta cla --
    ra na na mar A -- ve mar can -- te -- mos can -- "ción" flor luz mar
    xun -- tos ver -- de xun -- tos pa -- ra del a mar si -- len -- cio
    si -- len -- cio mar A -- ve A --
    }


% The score definition
\score {
    <<
        
        \new Staff
        <<
            \set Staff.instrumentName = "Voz"
            
            \context Staff << 
                \mergeDifferentlyDottedOn\mergeDifferentlyHeadedOn
                \context Voice = "PartPOneVoiceOne" {  \PartPOneVoiceOne }
                \new Lyrics \lyricsto "PartPOneVoiceOne" { \set stanza = "1." \PartPOneVoiceOneLyricsOne }
                >>
            >>
        
        >>
    \layout {}
    % To create MIDI output, uncomment the following line:
    %  \midi {\tempo 4 = 100 }
    }

