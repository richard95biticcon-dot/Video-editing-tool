/**
 * Ready-made keys for people who come from another editor. Only functions this app has are listed; everything else keeps
 * its standard key, unless that key is taken here. An empty text means: this function has no key there.
 *
 * Read on 22 December 2026 in search results that quote the makers' own pages, because the pages themselves could not be
 * opened from where this was written. Compare with the address beside each set before changing one.
 */
export interface KeySet {
  id: string;
  name: string;
  /** Where the maker lists the keys. */
  source: string;
  /** By action, see catalog.ts. Several keys are separated by spaces. */
  keys: Readonly<Record<string, string | { mac: string; other: string }>>;
}

/** Browsers keep Command+T for themselves in an ordinary tab, so what is on it there has a second key here. */
const DISSOLVE = 'mod+t alt+t';

export const KEY_SETS: readonly KeySet[] = [
  {
    // V, A, B, U, R, G, \ and the key of the keyboard window were not in what Adobe's page showed. They come from other people's lists of its defaults.
    // [ and ] for the sound of a clip are from memory: no list that was found names them.
    id: 'premiere', name: 'Premiere Pro', source: 'https://helpx.adobe.com/premiere/desktop/get-started/keyboard-shortcuts/default-keyboard-shortcuts.html',
    keys: {
      'edit.split': 'mod+k', 'edit.split-all': 'mod+shift+k', 'edit.trim-start': 'q', 'edit.trim-end': 'w', 'edit.extend': 'e',
      'edit.delete': 'del', 'edit.ripple-delete': 'shift+del', 'edit.transition': 'mod+d',
      'edit.paste-insert': 'mod+shift+v', 'edit.paste-look': 'mod+alt+v', 'edit.select-none': 'mod+shift+a esc',
      'edit.nudge-back': { mac: 'mod+left', other: 'alt+left' }, 'edit.nudge-on': { mac: 'mod+right', other: 'alt+right' },
      'edit.nudge-back-ten': { mac: 'mod+shift+left', other: 'alt+shift+left' }, 'edit.nudge-on-ten': { mac: 'mod+shift+right', other: 'alt+shift+right' },
      'edit.slip-back': 'mod+alt+left', 'edit.slip-on': 'mod+alt+right', 'edit.enable': { mac: 'mod+shift+e', other: 'shift+e' },
      'edit.match': 'f', 'edit.match-back': 'shift+r', 'edit.clips': 'mod+f',
      'edit.tool-select': 'v', 'edit.tool-blade': 'c', 'edit.tool-forward': 'a', 'edit.tool-roll': 'n', 'edit.tool-slip': 'y', 'edit.tool-slide': 'u', 'edit.tool-stretch': 'r',
      'edit.speed': 'mod+r', 'edit.volume': 'g', 'edit.louder': ']', 'edit.quieter': '[', 'edit.link': 'mod+l', 'edit.group': 'mod+g', 'edit.ungroup': 'mod+shift+g',
      'edit.ripple': 'b', 'edit.snapping': 's',
      'edit.marker': 'm', 'edit.mark-in': 'i', 'edit.mark-out': 'o', 'edit.mark-clip': 'x', 'edit.mark-clear': { mac: 'alt+x', other: 'mod+shift+x' }, 'edit.go-in': 'shift+i', 'edit.go-out': 'shift+o',
      'edit.zoom-in': '= +', 'edit.zoom-out': '-', 'edit.zoom-fit': '\\',
      'viewer.insert': ',', 'viewer.overwrite': '.', 'viewer.subclip': 'mod+u',
      // Not from Premiere, which has no search of this kind. Its usual key splits clips there.
      'app.search': 'mod+/',
    },
  },
  {
    id: 'resolve', name: 'DaVinci Resolve', source: 'https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_11_Mac_Keyboard_Shortcuts.pdf',
    keys: {
      'edit.split': 'mod+b mod+\\', 'edit.join': 'alt+\\', 'edit.trim-start': '{', 'edit.trim-end': '}', 'edit.extend': 'e',
      'edit.delete': 'del', 'edit.ripple-delete': 'shift+del', 'edit.transition': DISSOLVE,
      'edit.paste-insert': 'mod+shift+v', 'edit.paste-look': 'alt+v', 'edit.select-on': 'alt+y',
      'edit.nudge-back': ',', 'edit.nudge-on': '.', 'edit.nudge-back-ten': '<', 'edit.nudge-on-ten': '>', 'edit.enable': 'd', 'edit.match': 'f',
      'edit.tool-select': 'a', 'edit.tool-blade': 'b', 'edit.tool-forward': 'y', 'edit.ripple': 't', 'edit.snapping': 'n',
      // R is from other people's lists.
      'edit.speed': 'r mod+r', 'edit.link': 'mod+alt+l',
      'edit.marker': 'm', 'edit.mark-in': 'i', 'edit.mark-out': 'o', 'edit.mark-clip': 'x', 'edit.mark-clear': 'alt+x',
      'edit.loop': 'mod+/', 'edit.zoom-in': 'mod+= =', 'edit.zoom-out': 'mod+- -', 'edit.zoom-fit': 'shift+z',
      'viewer.insert': 'f9', 'viewer.overwrite': 'f10', 'viewer.top': 'f12', 'viewer.fit': 'shift+f11', 'viewer.append': 'shift+f12',
    },
  },
  {
    id: 'final-cut', name: 'Final Cut Pro', source: 'https://support.apple.com/guide/final-cut-pro/keyboard-shortcuts-ver90ba5929/mac',
    keys: {
      'edit.split': 'mod+b', 'edit.split-all': 'mod+shift+b', 'edit.trim-start': 'alt+[', 'edit.trim-end': 'alt+]', 'edit.extend': 'shift+x',
      // There, deleting closes the gap, and Shift leaves one.
      'edit.delete': 'shift+del', 'edit.ripple-delete': 'del', 'edit.transition': DISSOLVE, 'edit.freeze': 'alt+f',
      'edit.paste-insert': 'mod+v', 'edit.paste': 'alt+v', 'edit.paste-look': 'mod+shift+v', 'edit.duplicate': 'mod+d', 'edit.select-none': 'mod+shift+a esc',
      'edit.clips': 'mod+f', 'edit.match': 'shift+f', 'edit.enable': 'v',
      'edit.nudge-back': ',', 'edit.nudge-on': '.', 'edit.nudge-back-ten': '<', 'edit.nudge-on-ten': '>',
      'edit.cut-back': 'up ;', 'edit.cut-on': "down '", 'edit.loop': 'mod+l',
      // Command+R for the speed is from memory: no list that was found names it.
      'edit.speed': 'mod+r', 'edit.length': { mac: 'ctrl+d', other: 'alt+d' }, 'edit.louder': { mac: 'ctrl+=', other: 'alt+=' }, 'edit.quieter': { mac: 'ctrl+-', other: 'alt+-' }, 'edit.nest': 'alt+g',
      'edit.tool-select': 'a', 'edit.tool-blade': 'b', 'edit.tool-roll': 't', 'edit.closed-up': 'p', 'edit.snapping': 'n',
      'edit.mark-in': 'i', 'edit.mark-out': 'o', 'edit.mark-clip': 'x', 'edit.mark-clear': 'alt+x',
      'edit.zoom-in': 'mod+= =', 'edit.zoom-out': 'mod+- -', 'edit.zoom-fit': 'shift+z',
      'viewer.insert': 'w', 'viewer.overwrite': 'd', 'viewer.top': 'q', 'viewer.append': 'e',
      'app.export': 'mod+e', 'app.change-keys': 'mod+alt+k',
    },
  },
  {
    id: 'capcut', name: 'CapCut', source: 'https://www.capcut.com/resource/capcut-desktop-tutorial',
    keys: {
      'edit.split': 'mod+b', 'edit.split-all': 'mod+shift+b', 'edit.trim-start': 'q', 'edit.trim-end': 'w',
      'edit.delete': 'del', 'edit.ripple-delete': 'mod+shift+d shift+del', 'edit.duplicate': 'mod+d',
      'edit.tool-select': 'a', 'edit.tool-blade': 'b', 'edit.closed-up': 'p', 'edit.snapping': 'n', 'edit.mute': 'm', 'edit.detach': 'mod+shift+s',
      'edit.mark-in': 'i', 'edit.mark-out': 'o',
      'edit.zoom-in': 'mod+= =', 'edit.zoom-out': 'mod+- -', 'edit.zoom-fit': 'shift+z',
      'app.export': 'mod+e',
    },
  },
];
