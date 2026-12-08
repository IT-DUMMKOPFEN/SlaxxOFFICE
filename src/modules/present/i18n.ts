// SlaxxOFFICE – Presenter texts
import { settings } from '../../lib/state.svelte';

const de = {
  newSlide: 'Neue Folie', layout: 'Layout', lTitle: 'Titelfolie', lTitleContent: 'Titel und Inhalt', lTwo: 'Zwei Inhalte', lSection: 'Abschnitt',
  lTitleOnly: 'Nur Titel', lBlank: 'Leer', duplicate: 'Folie duplizieren', dupEl: 'Duplizieren', deleteSlide: 'Folie löschen', moveUp: 'Nach oben', moveDown: 'Nach unten',
  textbox: 'Textfeld', image: 'Bild', shape: 'Form', rect: 'Rechteck', roundRect: 'Abgerundetes Rechteck', ellipse: 'Ellipse', triangle: 'Dreieck',
  arrow: 'Pfeil', line: 'Linie', star: 'Stern', diamond: 'Raute', fill: 'Füllung', stroke: 'Linienfarbe', noFill: 'Keine', front: 'In den Vordergrund',
  back: 'In den Hintergrund', delete: 'Löschen', background: 'Hintergrund', transition: 'Übergang', tNone: 'Kein Übergang', tFade: 'Überblenden',
  tPush: 'Schieben', tWipe: 'Wischen', tZoom: 'Zoom', allSlides: 'Für alle Folien', present: 'Vorführen', fromStart: 'Von Anfang an',
  fromCurrent: 'Ab aktueller Folie', notes: 'Notizen für den Vortrag …', slide: 'Folie', of: 'von', fontSize: 'Schriftgröße', bold: 'Fett',
  italic: 'Kursiv', underline: 'Unterstrichen', color: 'Schriftfarbe', left: 'Links', center: 'Zentriert', right: 'Rechts', bullets: 'Aufzählung',
  numbers: 'Nummerierung', vTop: 'Oben', vMiddle: 'Mitte', vBottom: 'Unten', presenter: 'Referentenansicht', next: 'Nächste Folie', end: 'Ende der Präsentation',
  endHint: 'Klicken oder Esc zum Beenden', ratio: 'Seitenverhältnis', imageFilter: 'Bilder', bgImage: 'Hintergrundbild …', bgNone: 'Kein Hintergrundbild',
  help: '←/→ Folie · B Schwarz · P Referentenansicht · Esc Ende', elapsed: 'Zeit', copy: 'Kopieren', paste: 'Einfügen', font: 'Schriftart',
};
type Key = keyof typeof de;
const en: Record<Key, string> = {
  newSlide: 'New slide', layout: 'Layout', lTitle: 'Title slide', lTitleContent: 'Title and content', lTwo: 'Two content', lSection: 'Section header',
  lTitleOnly: 'Title only', lBlank: 'Blank', duplicate: 'Duplicate slide', dupEl: 'Duplicate', deleteSlide: 'Delete slide', moveUp: 'Move up', moveDown: 'Move down',
  textbox: 'Text box', image: 'Picture', shape: 'Shape', rect: 'Rectangle', roundRect: 'Rounded rectangle', ellipse: 'Ellipse', triangle: 'Triangle',
  arrow: 'Arrow', line: 'Line', star: 'Star', diamond: 'Diamond', fill: 'Fill', stroke: 'Outline', noFill: 'None', front: 'Bring to front',
  back: 'Send to back', delete: 'Delete', background: 'Background', transition: 'Transition', tNone: 'No transition', tFade: 'Fade',
  tPush: 'Push', tWipe: 'Wipe', tZoom: 'Zoom', allSlides: 'Apply to all slides', present: 'Present', fromStart: 'From beginning',
  fromCurrent: 'From current slide', notes: 'Speaker notes …', slide: 'Slide', of: 'of', fontSize: 'Font size', bold: 'Bold',
  italic: 'Italic', underline: 'Underline', color: 'Font colour', left: 'Left', center: 'Center', right: 'Right', bullets: 'Bullets',
  numbers: 'Numbering', vTop: 'Top', vMiddle: 'Middle', vBottom: 'Bottom', presenter: 'Presenter view', next: 'Next slide', end: 'End of presentation',
  endHint: 'Click or press Esc to exit', ratio: 'Aspect ratio', imageFilter: 'Pictures', bgImage: 'Background picture …', bgNone: 'No background picture',
  help: '←/→ slide · B black · P presenter view · Esc exit', elapsed: 'Time', copy: 'Copy', paste: 'Paste', font: 'Font',
};

export function pt(k: Key): string {
  return (settings.lang === 'de' ? de : en)[k] ?? de[k];
}
