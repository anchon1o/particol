\version "2.24.3"
% automatically converted by musicxml2ly from ../fixtures-ms/f03.musicxml
\pointAndClickOff

\header {
    title =  "Canción 3"
    composer =  Proba
    }

\layout {
    \context { \Score
        autoBeaming = ##f
        }
    }
PartPOneVoiceOne =  \relative b' {
    \clef "treble" \numericTimeSignature\time 4/4 \key d \major | % 1
    b4 b4 d8 c8 e4 | % 2
    d4 e4 d8 d8 e4 | % 3
    e2 g4 r4 | % 4
    r2 g4 f4 | % 5
    e4 d8 d8 f2 | % 6
    g4 g4 g8 g8 g4 | % 7
    g4 g8 f8 g2 | % 8
    f4 g8 e8 d2 | % 9
    f2 e4 d4 | \barNumberCheck #10
    e8 c8 d8 c8 e2 | % 11
    f8 f8 g4 f4 d4 | % 12
    c8 d8 f8 e8 d2 | % 13
    d4 c4 e8 d8 r4 | % 14
    d2 d2 \bar "|."
    }

PartPOneVoiceOneLyricsOne =  \lyricmode {\set ignoreMelismata = ##t luz
    noi -- te de ti vi -- da A -- ve can -- ta "lú" -- a ver -- de can
    -- ta mar ro -- sa can -- te -- mos Ma -- ri -- a ro -- sa A -- ve
    che -- a che -- a luz de can -- ta can -- te -- mos ti vi -- da mar
    del al -- ba flor xun -- tos ro -- sa vi -- da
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

