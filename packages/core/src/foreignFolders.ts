/** Folders that a Mac shows as one file. What lies in them belongs to another program, with small copies of everything beside it. */
const FOREIGN: readonly (readonly [RegExp, string])[] = [
  [/\.(photoslibrary|migratedphotolibrary|aplibrary)$/i, 'This is the library of the Photos app. Drag the pictures and videos you want out of Photos, or choose them there and use File, Export.'],
  [/\.(imovielibrary|theater|fcpbundle|tvlibrary|musiclibrary|band|logicx)$/i, 'This is the library of another program. Export from there what you want to use, then bring that in.'],
];

/** Why a folder with this name is left out, or undefined for an ordinary one. */
export const foreignFolder = (name: string): string | undefined => FOREIGN.find(([ending]) => ending.test(name))?.[1];
