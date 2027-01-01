import { dayMonthYear } from "./dates.ts";
import { texts } from "./language.ts";

type Why = "not_opened" | "no_answer" | "trash" | "not_whole" | "no_reading";
type Mark = "added" | "taken_out" | "was" | "now" | "moved_away" | "moved_here";
type Kind = "image" | "file" | "page" | "database" | "link";

const counts = (kinds: readonly Kind[], names: Readonly<Record<Kind, readonly [string, string]>>): string =>
  (Object.keys(names) as Kind[]).map((kind) => [kinds.filter((each) => each === kind).length, names[kind]] as const).filter(([n]) => n > 0).map(([n, [one, many]]) => `${n} ${n === 1 ? one : many}`).join(", ");

export const processTexts = texts({
  untitled: "Untitled",
  file: (name: string) => name,
  counted: (kinds: readonly Kind[]) => counts(kinds, { image: ["image", "images"], file: ["file", "files"], page: ["page", "pages"], database: ["database", "databases"], link: ["link", "links"] }),
  beside: (what: string) => `What these hold isn't part of it, since I read only this text: ${what}.\n`,
  ask: (title: string, text: string, beside: string) => `"${title}" isn't approved yet. It says:\n\n${text}\n\n${beside}Do you approve it? A task that names it then starts with no plan to agree, until its text changes. (yes / no)`,
  follows: (title: string, at: string) => `I follow "${title}", as you approved it on ${dayMonthYear(at.slice(0, 10))}.`,
  changed: (title: string, at: string, marked: string, beside: string) => `"${title}" changed since you approved it on ${dayMonthYear(at.slice(0, 10))}. I follow nothing of the change until you approve it. This is its text now, with what changed marked at the left:\n\n${marked}\n\n${beside}Do you approve it as it is now? (yes / no)`,
  mark: { added: "added", taken_out: "taken out", was: "was", now: "now", moved_away: "moved away", moved_here: "moved here" } satisfies Record<Mark, string>,
  part: { title: "Name:", description: "Description:", text: "Text:" },
  not_read: (title: string, why: string) => `I can't go by "${title}": ${why}. So we agree the plan for this task.`,
  why: {
    not_opened: "Notion doesn't let me open the page", no_answer: "Notion didn't answer", trash: "its page is in the trash",
    not_whole: "Notion didn't give its text whole", no_reading: "I haven't read its page",
  } satisfies Record<Why, string>,
  empty: (title: string) => `"${title}" has no text, so there is nothing to approve. So we agree the plan for this task.`,
  excluded: "This task names a process on a page you excluded, so I don't read it or follow it. We agree the plan for this task.",
  moved_on: (title: string) => `"${title}" changed after you were shown its text, so nothing was approved. Read it again and ask again.`,
  approved: (title: string) => `Approved: "${title}". I keep this text, and ask again when it changes.\n`,
  withdrawn: (title: string) => `"${title}" isn't approved any more. I agree the plan of each task that names it.\n`,
  none: "You hadn't approved that page. Nothing changed.\n",
  unreadable: (path: string) => `${path} can't be read as a process you approved: put it back from Git, or remove it and approve the process again`,
}, {
  untitled: "Sin título",
  file: (name) => ({ image: "imagen", file: "archivo", embed: "contenido insertado" })[name] ?? name,
  counted: (kinds) => counts(kinds, { image: ["imagen", "imágenes"], file: ["archivo", "archivos"], page: ["página", "páginas"], database: ["base de datos", "bases de datos"], link: ["enlace", "enlaces"] }),
  beside: (what) => `Lo que hay dentro de esto no forma parte, porque solo leo este texto: ${what}.\n`,
  ask: (title, text, beside) => `Todavía no has aprobado «${title}». Dice:\n\n${text}\n\n${beside}¿Lo apruebas? Una tarea que lo nombre empezará sin acordar un plan, hasta que cambie su texto. (sí / no)`,
  follows: (title, at) => `Sigo «${title}», como lo aprobaste el ${dayMonthYear(at.slice(0, 10))}.`,
  changed: (title, at, marked, beside) => `«${title}» cambió desde que lo aprobaste el ${dayMonthYear(at.slice(0, 10))}. No sigo nada del cambio hasta que lo apruebes. Este es su texto ahora, con lo que cambió marcado a la izquierda:\n\n${marked}\n\n${beside}¿Lo apruebas como está ahora? (sí / no)`,
  mark: { added: "añadido", taken_out: "quitado", was: "antes", now: "ahora", moved_away: "ya no aquí", moved_here: "movido aquí" },
  part: { title: "Nombre:", description: "Descripción:", text: "Texto:" },
  not_read: (title, why) => `No puedo guiarme por «${title}»: ${why}. Así que acordamos el plan de esta tarea.`,
  why: {
    not_opened: "Notion no me deja abrir la página", no_answer: "Notion no respondió", trash: "su página está en la papelera",
    not_whole: "Notion no dio su texto completo", no_reading: "no he leído su página",
  },
  empty: (title) => `«${title}» no tiene texto, así que no hay nada que aprobar. Acordamos el plan de esta tarea.`,
  excluded: "Esta tarea nombra un proceso de una página que excluiste, así que ni la leo ni la sigo. Acordamos el plan de esta tarea.",
  moved_on: (title) => `«${title}» cambió después de mostrarte su texto, así que no se aprobó nada. Léelo y pregunta otra vez.`,
  approved: (title) => `Aprobado: «${title}». Guardo este texto y vuelvo a preguntar cuando cambie.\n`,
  withdrawn: (title) => `«${title}» ya no está aprobado. Acuerdo el plan de cada tarea que lo nombre.\n`,
  none: "No habías aprobado esa página. No cambió nada.\n",
  unreadable: (path) => `${path} no se puede leer como un proceso que aprobaste: recupéralo de Git, o quítalo y aprueba el proceso otra vez`,
});
