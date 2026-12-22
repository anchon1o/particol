\version "2.24.3"
% automatically converted by musicxml2ly from ../fixtures-ms/f04.musicxml
\pointAndClickOff

\header {
    title =  "Canción 4"
    composer =  Proba
    }

\layout {
    \context { \Score
        autoBeaming = ##f
        }
    }
PartPOneVoiceOne =  \relative c'' {
    \clef "treble" \numericTimeSignature\time 4/4 \key c \major | % 1
    c4 r4 b4 g4 | % 2
    f2 g2 | % 3
    a4 g4 a4 c4 | % 4
    r2 c4 c4 | % 5
    c4 b4 a8 b8 c4 | % 6
    b4 b4 d2 | % 7
    d2 c4 d4 | % 8
    e4 e4 c4 a4 | % 9
    a8 a8 g4 a4 g4 | \barNumberCheck #10
    f2 g4 f4 | % 11
    e4 d8 e8 d2 | % 12
    e1 \bar "|."
    }

PartPOneVoiceOneLyricsOne =  \lyricmode {\set ignoreMelismata = ##t ro
    -- sa ver -- de ti can -- "ción" can -- "ción" de flor o de mar mar
    ti del o ver -- de cla -- ra al -- ba luz vi -- da can -- "ción" can
    -- ta si -- len -- cio vi -- da Ma -- ri -- a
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

