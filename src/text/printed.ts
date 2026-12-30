import { texts } from "./language.ts";

type PlaceKind = "domain" | "area" | "project";

const longDay = (locale: string, day: string, today: string): string =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC", ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) }).format(new Date(`${day}T00:00:00Z`));
const inside = (parent: string | null): string => parent === null ? "" : ` (${parent})`;

const numbered = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export const printedTexts = texts({
  audit: {
    no_repos: (noneLinked: boolean) => `No unmapped repo beside your ${noneLinked ? "linked repos (none is linked)" : "linked repos"}.\n`,
    repos: (n: number, list: string) => `${n} repo${n === 1 ? "" : "s"} on disk the brain doesn't map:\n${list}\n`,
    wrote: (n: number, path: string, dryRun: boolean) => `${dryRun ? "Would write" : "Wrote"} ${n} test question${n === 1 ? "" : "s"} to ${path}.\n`,
    no_questions: "No test questions yet.\n",
    questions: (n: number, written: string, changed: number) => `${n} test question${n === 1 ? "" : "s"} from ${written}${changed === 0 ? "" : `; ${changed} no longer ha${changed === 1 ? "s its" : "ve their"} note`}.\n`,
  },
  query: {
    read: (read: number, withheld: number) => `${read} read, ${withheld} withheld.\n`,
    candidates: (n: number) => `${n} candidate${n === 1 ? "" : "s"}.\n`,
    place: (title: string, kind: PlaceKind) => `${title}, the ${{ domain: "Domain", area: "Area", project: "project" }[kind]}`,
    places: (places: readonly string[], more: number) => places.length === 0 ? "No Domain, Area or project has that name." : `Which one? ${places.join(" · ")}${more === 0 ? "" : ` · ${more} more`}`,
  },
  place: {
    in_domain: (title: string, areas: number, projects: number) => `Working in ${title}: ${numbered(areas, "area", "areas")}, ${numbered(projects, "active project", "active projects")}.`,
    in_area: (title: string, parent: string | null, projects: number) => `Working in ${title}${inside(parent)}: ${numbered(projects, "active project", "active projects")}.`,
    in_project: (title: string, parent: string | null, state: string) => `Working in ${title}${inside(parent)}${state}.`,
    state: { planned: ", planned", on_hold: ", on hold", done: ", a finished project", cancelled: ", a cancelled project", archived: ", an archived project" },
    last_read: (day: string, today: string) => ` Notion last read on ${longDay("en-GB", day, today)}.`,
  },
  recall: {
    list: (memories: number, rules: number) => `${memories} memor${memories === 1 ? "y" : "ies"}, ${rules} rule${rules === 1 ? "" : "s"} in My rules.\n`,
    nothing: "Nothing to recall.\n",
    results: (n: number) => `${n} result${n === 1 ? "" : "s"}.\n`,
  },
  reflect: {
    clusters: (n: number, held: number) => `${n} cluster${n === 1 ? "" : "s"}${held === 0 ? "" : `, ${held} held`}.\n`,
  },
  lint: {
    none: "No issues.\n",
    counts: (issues: string, errors: number, warnings: number) => `${issues}\n${errors} errors, ${warnings} warnings\n`,
  },
}, {
  audit: {
    no_repos: (noneLinked) => `No hay repos que el cerebro no conozca junto a tus repos enlazados${noneLinked ? " (no hay ninguno enlazado)" : ""}.\n`,
    repos: (n, list) => `${numbered(n, "repo", "repos")} en el disco que el cerebro no conoce:\n${list}\n`,
    wrote: (n, path, dryRun) => `${dryRun ? `Se ${n === 1 ? "escribiría" : "escribirían"} ${numbered(n, "pregunta", "preguntas")} de prueba` : numbered(n, "pregunta de prueba escrita", "preguntas de prueba escritas")} en ${path}.\n`,
    no_questions: "Todavía no hay preguntas de prueba.\n",
    questions: (n, written, changed) => `${numbered(n, "pregunta", "preguntas")} de prueba del ${written}${changed === 0 ? "" : `; ${changed} ya no ${changed === 1 ? "tiene" : "tienen"} su nota`}.\n`,
  },
  query: {
    read: (read, withheld) => `${numbered(read, "nota leída", "notas leídas")}, ${numbered(withheld, "oculta", "ocultas")}.\n`,
    candidates: (n) => `${numbered(n, "nota candidata", "notas candidatas")}.\n`,
    place: (title, kind) => `${title}, ${{ domain: "el dominio", area: "el área", project: "el proyecto" }[kind]}`,
    places: (places, more) => places.length === 0 ? "Ningún dominio, área o proyecto tiene ese nombre." : `¿Cuál? ${places.join(" · ")}${more === 0 ? "" : ` · ${more} más`}`,
  },
  place: {
    in_domain: (title, areas, projects) => `Trabajando en ${title}: ${numbered(areas, "área", "áreas")}, ${numbered(projects, "proyecto activo", "proyectos activos")}.`,
    in_area: (title, parent, projects) => `Trabajando en ${title}${inside(parent)}: ${numbered(projects, "proyecto activo", "proyectos activos")}.`,
    in_project: (title, parent, state) => `Trabajando en ${title}${inside(parent)}${state}.`,
    state: { planned: ", planificado", on_hold: ", en pausa", done: ", un proyecto terminado", cancelled: ", un proyecto cancelado", archived: ", un proyecto archivado" },
    last_read: (day, today) => ` Notion se leyó por última vez el ${longDay("es", day, today)}.`,
  },
  recall: {
    list: (memories, rules) => `${numbered(memories, "memoria", "memorias")}, ${numbered(rules, "regla", "reglas")} en «My rules».\n`,
    nothing: "No hay nada que recordar.\n",
    results: (n) => `${numbered(n, "resultado", "resultados")}.\n`,
  },
  reflect: {
    clusters: (n, held) => `${numbered(n, "grupo de notas", "grupos de notas")}${held === 0 ? "" : `, ${held} sin ofrecer`}.\n`,
  },
  lint: {
    none: "No hay problemas.\n",
    counts: (issues, errors, warnings) => `${issues}\n${numbered(errors, "error", "errores")}, ${numbered(warnings, "aviso", "avisos")}\n`,
  },
});
