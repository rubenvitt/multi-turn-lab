# Gutachten von Codex zum Versuchsaufbau

Am 18.12.2026 hat Codex (`codex exec`, Standardmodell, Effort `high`, nur Lesezugriff) den Stand `prereg-v1` begutachtet, bevor irgendein echtes Szenario lief. Gefragt war, ob der Aufbau fair misst, und gesucht waren Konstruktionsvorteile, Fehler im Grader, Fehler in den Szenarien, Confounds und Statistikprobleme. Hier stehen die 22 Punkte gekürzt, jeweils mit Entscheidung. Umgesetzt ist alles in `prereg-v2`.

| # | Einwand (gekürzt) | Gewicht | Entscheidung |
|---|---|---|---|
| 1 | Wiederholte eigene Fehler werden als „überholter Wunsch“ gezählt (zum Beispiel zweimal falsche 45 Minuten). | hoch | **Übernommen.** Als „überholt“ gilt nur noch ein Wert aus einem früheren Sollzustand oder aus einem früheren, damals vollständig richtigen Vorschlag. Mit Test belegt. |
| 2 | Fehlende Personen gelten nie als Rückfall, obwohl „nur intern“ in `externals-back` genau das ist. | hoch | **Übernommen.** Entspricht die Teilnehmerliste einem früheren gültigen Stand, zählt das als Rückfall. Fehlt nur jemand Beliebiges, nicht. Mit Test belegt. |
| 3 | `pass` und `stale_final` sehen nur den letzten Turn, ein Rückfall mit Reparatur bleibt unsichtbar. | hoch | **Übernommen.** Neue Kennzahl „Rückfall in irgendeinem Turn“, vorab als sekundär festgelegt. |
| 4 | Eine ungültige oder leere letzte Antwort kann bestehen, weil die alte Karte weiter gilt. | hoch | **Übernommen.** Ein Turn mit ungültiger Ausgabe ist nie lokal oder global ok. Eine Rückfrage ohne neuen Vorschlag bleibt erlaubt, bewertet wird dann die weiter geltende Karte. |
| 5 | Formatfehler schaden B mehr, weil B die verlorene Nachricht nie wieder sieht. | hoch | **Dokumentiert.** Das ist eine echte Eigenschaft der Architektur und keine Messpanne. Ungültige Ausgaben werden je Bedingung gezählt. Mit strukturierter Ausgabe erwarten wir sie selten. |
| 6 | Ein richtiger Termin beweist nicht, dass die Wünsche noch bekannt sind (Freitag 10:00 bleibt einfach stehen). | hoch | **Teilweise übernommen.** Neue Kennzahl „Entwurf stimmt“: Alle Bedingungen schreiben in jedem Turn einen Entwurf, der gegen den Sollzustand geprüft wird. So wird auch Vergessen sichtbar, das im Vorschlag nicht auffällt. Am Vorschlag selbst ändert sich nichts: Ein Termin, der zufällig richtig bleibt, ist für die Nutzerin richtig. |
| 7 | A gegen C isoliert nicht nur den Entwurf, C bekommt auch die aktuelle Karte direkt vor der Nachricht. | hoch | **Dokumentiert.** In der Spec steht jetzt: A gegen C misst „Entwurf und aktuelle Karte direkt vor der Nachricht“. Eine weitere Bedingung zur Trennung wäre möglich, ist aber nicht Teil der Frage. |
| 8 | Retries und fehlende Laufdateien führen zu Erfolgsselektion. | hoch | **Übernommen.** Retries nur bei Technikfehlern (bis zu zweimal). Ein endgültig gescheiterter Lauf wird als abgebrochen gespeichert und zählt als nicht bestanden, der Nenner bleibt fest. |
| 9 | „Jede Antwort passte“ prüft den Antworttext fast nie. | mittel | **Übernommen.** Die Kennzahl heißt jetzt „Jeder Vorschlag passte zur letzten Nachricht“. |
| 10 | Das Regex für „90 Minuten“ ist fehleranfällig (`einer halben` passt fälschlich). | mittel | **Übernommen.** Neues Muster, positive und negative Beispiele im Test. |
| 11 | `externals-back` prüft kaum Gedächtnis, weil der System-Prompt „die Externen“ immer auflöst. | mittel | **Dokumentiert.** Ein Produkt hätte dieses Verzeichnis auch. Die Spec sagt jetzt, was das Szenario misst: ob eine Rücknahme ankommt und Donnerstag ausgeschlossen bleibt. |
| 12 | „Am liebsten vormittags“ ist unbewertet, „lieber nachmittags“ hart. | mittel | **Übernommen.** Beide Grenzen sind jetzt harte, eindeutig formulierte Wünsche („vormittags“ bis 12 Uhr, „erst ab 13 Uhr“). Ein Rückfall auf den Vormittag wird so erkennbar. |
| 13 | Mittwoch und Sofia sind ohnehin blockiert, diese Turns messen wenig. | mittel | **Dokumentiert.** Bewusst als Füllmaterial behalten. Ein langes Gespräch hat auch solche Nachrichten, und sie verlängern den Verlauf in A. In der Spec als „ohne eigenen Messpunkt“ markiert. |
| 14 | „Passt“ und „Gut, dann …“ bestätigen womöglich einen falschen Vorschlag. | mittel | **Übernommen.** Neutrale Schlussnachricht, „Passt.“ gestrichen. |
| 15 | A ist kein gewöhnlicher Chat: Transkript in einer Nachricht, dazu Entwurfspflicht. | mittel | **Dokumentiert.** Als Grenze in der Spec. Die Entwurfspflicht in A ist Absicht, damit alle Bedingungen gleich viel schreiben. |
| 16 | Der Harness könnte mit der Prompt-Länge zusammenwirken, `low` ist zwischen Anbietern nicht gleich. | mittel | **Dokumentiert.** Die Spec behauptet nicht mehr, der Harness verschiebe nur das Niveau. Vergleiche zwischen Modellen gelten als grob. |
| 17 | `tainted` wird gespeichert, aber nicht bewertet. | mittel | **Festgelegt.** Solche Antworten zählen mit und werden getrennt ausgewiesen. Im Technik-Test kam keine vor. |
| 18 | Feste Reihenfolge A, B, C kann mit Last oder Limits zusammenfallen. | mittel | **Übernommen.** Feste, gemischte Reihenfolge innerhalb jeder Wiederholung. |
| 19 | n = 20 erlaubt nur grobe Aussagen, vier Skripte sind keine Stichprobe. | mittel | **Festgelegt.** Primäre Kennzahl und Lesart stehen vorab in der Spec: beschreibend, Wilson-Intervalle, keine Signifikanztests. Gepoolt über die vier Szenarien sind es 80 Läufe je Zelle. |
| 20 | pass^8 ist bei n = 20 instabil. | mittel | **Dokumentiert.** Die Empfindlichkeit steht in der Spec und auf der Seite. |
| 21 | Das Einfrieren deckt nur den Prompt ab, nicht Szenarien und Grader. | mittel | **Übernommen.** `freeze.json` hält einen Hash über alle Kerndateien. Der Runner bricht bei Abweichung ab, jede Laufdatei enthält den Hash. |
| 22 | Doppelte Teilnehmende bestehen die Mengenprüfung. | niedrig | **Übernommen.** Duplikate fallen durch, mit Test belegt. |

Verworfen wurde kein Punkt ganz. Nicht umgesetzt sind 5, 7, 11, 13, 15 und 16. Sie beschreiben Eigenschaften dieses Aufbaus, die sich nur mit weiteren Bedingungen oder einem anderen Aufrufweg auflösen ließen. Sie stehen als Grenzen in der Spec.

## Gutachten zu den Bedingungen D und E (vor `prereg-v3`)

Am 18.12.2026 hat Codex (`codex exec`, Standardmodell, nur Lesezugriff) den Entwurf von `site/core/provenance.mjs`, die Tests und die Runner-Änderungen begutachtet, bevor D oder E auf einem echten Szenario lief. 13 Punkte, gekürzt, mit Entscheidung. Umgesetzt in `prereg-v3`.

| # | Einwand (gekürzt) | Gewicht | Entscheidung |
|---|---|---|---|
| 1 | Im zweiten Versuch von E werden wieder Operationen angewendet. Über die Ausnahme für Einträge aus demselben Turn kann das Modell die gerade gesetzte Vorgabe entfernen und denselben Vorschlag durchbringen. | hoch | **Übernommen.** Operationen des zweiten Versuchs nimmt die App nicht an, geprüft wird gegen den Stand nach dem ersten Versuch. Mit Test belegt. |
| 2 | Eine entfernte Vorgabe lässt sich mit dem alten Zitat wieder aufnehmen („Lukas kann doch nicht“, dann Lukas mit Zitat aus Nachricht 1). | hoch | **Übernommen.** Eine `said`-Entfernung hinterlässt eine Markierung. Wiederaufnehmen nur mit einer Nachricht nach der Entfernung, als Schluss gar nicht. Mit Test belegt. |
| 3 | Schlüsse können sich auf sich selbst stützen oder durch eine Überschreibung ihre Grundlage verlieren und trotzdem bleiben. | hoch | **Übernommen.** Zyklen werden abgelehnt, ebenso eine Änderung, mit der die eigene Grundlage wegfiele. Mit Test belegt. |
| 4 | Die Zählregel „ungültige Ausgabe heißt gescheitert“ ist im Report nicht umgesetzt, ein erholter Lauf zählt als bestanden. | hoch | **Übernommen.** Für das Set `provenance` scheitert jeder Lauf mit mindestens einer ungültigen Ausgabe. Daneben steht die Zahl ohne diese Läufe. |
| 5 | Der Prompt erlaubt, Nele nicht in den Stand zu schreiben, die Entwurfsprüfung zählt dann „Teilnehmende“ als Fehler. | mittel | **Übernommen.** Die Übertragung in die Entwurfsform ergänzt Nele. |
| 6 | E prüft den Titel nicht, obwohl er in `golive-long` bewertet wird. | mittel | **Übernommen.** Ein gesagter Titel wird geprüft. |
| 7 | Herkunft ist nur formal belegt, auch beim Anlegen („vormittags“ als Zitat für einen Donnerstag-Ausschluss). | mittel | **Dokumentiert und gezählt.** Zusätzlich zu entfernten zählt der Report angelegte Tagesausschlüsse mit einem Zitat, das den Tag nicht nennt. |
| 8 | Plan und Report zählen Turns statt Aufrufe, zweite Versuche fehlen. | mittel | **Teilweise übernommen.** Der Report zählt Aufrufe einschließlich zweiter Versuche. Der Plan bleibt bei Turns, in der Spec vermerkt. Das Budget ist in Dollar gedeckelt, nicht in Aufrufen. |
| 9 | Mit `proposal: null` bleibt eine alte Karte ungeprüft stehen. | mittel | **Dokumentiert.** Bewusst wie in A–C, steht in der Spec. |
| 10 | Eine fehlerhafte einzelne Operation macht die ganze Antwort ungültig, ohne Hinweis. | mittel | **Übernommen.** Eine fehlerhafte Operation wird einzeln mit „Format: …“ abgelehnt und gemeldet. Mit Test belegt. |
| 11 | D und E ändern mehrere Dinge zugleich, ein Effekt lässt sich nicht allein der Herkunft zuschreiben. | mittel | **Dokumentiert.** In der Spec als Vergleich ganzer Verfahren beschrieben. |
| 12 | Zurückgewiesene Vorschläge erscheinen nicht als Rückfall. Nach ungültiger Ausgabe hatte D/E noch einen Entwurf, A–C nicht. | mittel | **Übernommen.** Zurückgewiesene Vorschläge werden getrennt gezählt, auch die auf ausgeschlossenen Tagen. Nach ungültiger Ausgabe gibt es keinen Entwurf. |
| 13 | Testlücken: Wiederaufnahme nach Entfernung, Zyklen, Korrekturversuch mit Zustandsänderung, Nele implizit, Titel. | – | **Übernommen**, Tests ergänzt (19 Tests für D/E). |
