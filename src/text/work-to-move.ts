import { texts } from "./language.ts";

const english = (folder: string): string => `move ${folder}'s work to its Factory`;
const spanish = (folder: string): string => `mueve el trabajo de ${folder} a su fábrica`;

export const moveTexts = texts({
  say: english,
  refused: (folder: string) => `Connected folders are Factories now, and the work of ${folder} is still tied to a project or an area. Nothing new is written there until it moves; what it has can still be read. To move it, say "${english(folder)}".`,
  listed: (count: number) => `${count === 1 ? "1 piece of work is" : `${count} pieces of work are`} still tied to a project or an area. Connected folders are Factories now, so nothing new is written there until you move it. What it has stays as it is.`,
  one: (folder: string, place: string) => `  ${folder} (${place}): say "${english(folder)}"`,
}, {
  say: spanish,
  refused: (folder) => `Las carpetas conectadas son ahora fábricas, y el trabajo de ${folder} sigue unido a un proyecto o a un área. No se escribe nada nuevo ahí hasta que se mueva; lo que tiene se puede leer. Para moverlo, di «${spanish(folder)}».`,
  listed: (count) => `${count === 1 ? "1 trabajo sigue unido" : `${count} trabajos siguen unidos`} a un proyecto o a un área. Las carpetas conectadas son ahora fábricas, así que no se escribe nada nuevo ahí hasta que lo muevas. Lo que tiene se queda como está.`,
  one: (folder, place) => `  ${folder} (${place}): di «${spanish(folder)}»`,
});
