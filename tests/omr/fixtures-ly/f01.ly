\version "2.24.3"
% automatically converted by musicxml2ly from ../fixtures-ms/f01.musicxml
\pointAndClickOff

\header {
    title =  "Canción 1"
    composer =  Proba
    }

\layout {
    \context { \Score
        autoBeaming = ##f
        }
    }
PartPOneVoiceOne =  \relative b' {
    \clef "treble" \numericTimeSignature\time 4/4 \key c \major | % 1
    b8 c8 c8 c8 d2 | % 2
    r4 r4 c8 d8 r4 | % 3
    e4 d4 b4 c4 | % 4
    b4 c4 a8 a8 a4 | % 5
    f8 g8 f8 g8 e2 | % 6
    f8 g8 e4 d4 f4 | % 7
    e2 d4 d4 | % 8
    e2 g2 | % 9
    b8 d8 e4 f4 r4 | \barNumberCheck #10
    f4 g4 f4 g4 | % 11
    f2 d2 | % 12
    c8 d8 e4 e4 d4 | % 13
    b2 d4 c4 | % 14
    e1 \bar "|."
    }

PartPOneVoiceOneLyricsOne =  \lyricmode {\set ignoreMelismata = ##t ro
    -- sa luz Ma -- ri -- a can -- ta ver -- de si -- len -- cio o a can
    -- te -- mos Ma -- ri -- a ti noi -- te Ma -- ri -- a can -- ta bran
    -- ca bran -- ca can -- ta de can -- ta si -- len -- cio bran -- ca
    Ma -- ri -- a ver -- de can -- te --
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

