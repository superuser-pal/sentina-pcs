import { texts } from "./language.ts";
import { PHRASES } from "./words.ts";

export const setupTexts = texts({
  next: {
    ready: "finish the install",
    map: "agree your map",
    notion: "see your map in Notion",
    "private-copy": "keep a private copy",
    project: "choose one project",
    answer: "use an answer",
  },
  line: (done: number, total: number, next: string | undefined) => `Setup: ${done} of ${total} done · ${next === undefined ? "" : `next: ${next} · `}say "set up my brain"`,
}, {
  next: {
    ready: "termina la instalación",
    map: "acuerda tu mapa",
    notion: "mira tu mapa en Notion",
    "private-copy": "guarda una copia privada",
    project: "elige un proyecto",
    answer: "usa una respuesta",
  },
  line: (done, total, next) => `Configuración: ${done} de ${total} pasos · ${next === undefined ? "" : `siguiente: ${next} · `}di «${PHRASES.set_up_my_brain.es}»`,
});
