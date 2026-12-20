const help = {
    en: `<h3>Goal and scoring</h3>
<p>Arrange the falling pieces to complete horizontal lines. The game ends when a new piece cannot enter the board.</p>
<p>Clearing one, two, three or four lines at once awards 40, 100, 300 or 1200 points, respectively, multiplied by the current level plus one. The level increases after every 10 lines.</p>
<h3>Keyboard controls</h3>
<ul>
<li><strong>Left / Right:</strong> move the piece.</li>
<li><strong>Up or A:</strong> rotate the piece.</li>
<li><strong>Down or Space:</strong> start a fast drop. Press a different key to stop it.</li>
<li><strong>P:</strong> pause or resume.</li>
<li><strong>H:</strong> open help.</li>
<li><strong>L:</strong> increase the level.</li>
</ul>
<h3>Touch controls</h3>
<p>Use the on-screen arrows, or tap near the piece to rotate it and swipe down on it to drop. Tap to either side of the piece to move it.</p>
<p>For more information, see <a href="https://en.wikipedia.org/wiki/Tetris" target="_blank" rel="noopener noreferrer">Tetris on Wikipedia</a>.</p>`,
    de: `<h3>Spielziel und Punkte</h3>
<p>Ordne die fallenden Steine so an, dass waagerechte Reihen voll werden. Das Spiel endet, wenn kein neuer Stein mehr auf das Spielfeld passt.</p>
<p>Für eine, zwei, drei oder vier gleichzeitig entfernte Reihen gibt es 40, 100, 300 beziehungsweise 1200 Punkte, multipliziert mit dem aktuellen Level plus eins. Nach jeweils 10 Reihen steigt das Level.</p>
<h3>Tastatursteuerung</h3>
<ul>
<li><strong>Links / Rechts:</strong> Stein bewegen.</li>
<li><strong>Hoch oder A:</strong> Stein drehen.</li>
<li><strong>Runter oder Leertaste:</strong> schnelles Fallen starten. Eine andere Taste stoppt es.</li>
<li><strong>P:</strong> pausieren oder fortsetzen.</li>
<li><strong>H:</strong> Hilfe öffnen.</li>
<li><strong>L:</strong> Level erhöhen.</li>
</ul>
<h3>Touchsteuerung</h3>
<p>Verwende die Pfeile auf dem Bildschirm. Alternativ tippe nahe am Stein, um ihn zu drehen, oder wische auf ihm nach unten, um ihn fallen zu lassen. Tippe seitlich vom Stein, um ihn zu bewegen.</p>
<p>Weitere Informationen: <a href="https://de.wikipedia.org/wiki/Tetris" target="_blank" rel="noopener noreferrer">Tetris auf Wikipedia</a>.</p>`,
};

export function getHelpText(locale: string): string {
    return locale.toLowerCase().startsWith("de") ? help.de : help.en;
}
