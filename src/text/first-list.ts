import { texts } from "./language.ts";

type Kinds = "same_name" | "near_name" | "lacks" | "name_too_long";
interface Enters { fresh: boolean; one_of_each: boolean; joined: boolean }
type Kind = "org" | "domain" | "area" | "goal" | "person" | "project";
const listed = (items: readonly string[], or: string): string => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ${or} ${items.at(-1)}`);
const count = (one: string, many: string) => (n: number): string => `${n} ${n === 1 ? one : many}`;

export type PairAnswer = "same" | "different";
const PAIR_EXAMPLES = { en: { same: "the same", different: "different" }, es: { same: "son lo mismo", different: "son distintas" } } as const;
export const PAIR_ANSWERS: Readonly<Record<PairAnswer, readonly string[]>> = {
  same: ["same", PAIR_EXAMPLES.en.same, PAIR_EXAMPLES.es.same, "es lo mismo", "lo mismo"],
  different: [PAIR_EXAMPLES.en.different, "two different things", PAIR_EXAMPLES.es.different, "distintas", "son distintos", "distintos", "son dos cosas"],
};

export const firstListTexts = texts({
  heading: (n: number) => (n === 1 ? "Your Notion has 1 thing that isn't in your brain yet." : `Your Notion has ${n} things that aren't in your brain yet.`),
  cannot_tell: "I can't tell what you wrote yourself from what ChatGPT or Claude wrote, so have a look first.",
  quoted: (title: string) => `"${title}"`,
  type: { org: "org", domain: "domain", area: "area", goal: "goal", person: "person", project: "project" } satisfies Record<Kind, string>,
  types: { org: "Orgs", domain: "Domains", area: "Areas", goal: "Goals", person: "People", project: "Projects" } satisfies Record<Kind, string>,
  count: { org: count("org", "orgs"), domain: count("domain", "domains"), area: count("area", "areas"), goal: count("goal", "goals"), person: count("person", "people"), project: count("project", "projects") } satisfies Record<Kind, (n: number) => string>,
  new_ones: (n: number) => `New (${n})`,
  of_type: (type: string, names: string, more: number) => `  ${type}: ${names}${more > 0 ? `, and ${more} more` : ""}`,
  kinds: { same_name: (n: number) => `There twice (${n})`, near_name: (n: number) => `The same, or two different? (${n})`, lacks: (n: number) => `Lacks something (${n})`, name_too_long: (n: number) => `Can't come in yet (${n})` } satisfies Record<Kinds, (n: number) => string>,
  numbered: (n: number, line: string) => `  ${n}. ${line}`,
  times: (title: string, type: string, times: number, also: string | null) => `${title} (${type}) is there ${times === 2 ? "twice" : `${times} times`}${also === null ? "" : `, also as ${also}`}: one goes in, ${times === 2 ? "the other stays" : "the others stay"} in Notion.`,
  in_brain: (title: string, type: string, joins: boolean, others: number, also: string | null) => `${title} (${type}) is already in your brain${also === null ? "" : `, and is there also as ${also}`}: ${joins ? `I join the two${others === 0 ? "" : `, and the ${others === 1 ? "other row stays" : "other rows stay"} in Notion`}` : `${others === 0 ? "that row stays" : "those rows stay"} in Notion`}.`,
  pair: (one: string, other: string | null, type: string, brain: boolean) => `${one} and ${other ?? "something"}${brain ? " in your brain" : ""} (${type})`,
  too_long: (title: string, type: string, most: number) => `${title} (${type}). Its name has more than ${most} characters: shorten it in Notion, and it comes in the next list.`,
  asks: (title: string, type: string, question: string) => `${title} (${type}). ${question}`,
  lacks: { why: "Why do you want it?", area: "Which area?", area_stays: (area: string) => `A yes doesn't take in its area, ${area}. Which area?` },
  more: (n: number) => `  And ${n} more: say "show me all".`,
  yes: ({ fresh, one_of_each, joined }: Enters, waits: boolean) => {
    const enter = [...(fresh ? ["what is new"] : []), ...(one_of_each ? ["one of each that is there twice"] : [])];
    const come = [...(enter.length === 0 ? [] : [`${enter.join(" and ")} ${enter.length === 1 ? "comes" : "come"} in`]), ...(joined ? ["what you already had is joined"] : [])];
    return `${come.length === 0 ? "None of these comes in by itself." : `Say "yes" and ${come.join(", and ")}.`}${!waits ? "" : come.length === 0 ? " What has a question waits for your answer." : " The rest waits for your answers."}`;
  },
  how: (examples: readonly string[], others: boolean) => `Answer ${others ? "the others " : ""}by number${examples.length === 0 ? "" : `, for example ${listed(examples, "or")}`}.`,
  example_pair: (n: number, answer: PairAnswer) => `"${n} ${PAIR_EXAMPLES.en[answer]}"`,
  example_area: (n: number, area: string) => `"${n} ${area}"`,
  no: `To change one, tell me its name or number. "No" leaves everything in Notion. Your Notion doesn't change with either answer.`,
  goals_on: "If a goal comes in, your brain starts to use Goals.",
  names: (names: string, more: number) => `${names}${more > 0 ? `, and ${more} more` : ""}`,
  taken: (counts: string) => `Taken in from your Notion: ${counts}. Each note says it came from Notion.`,
  linked: (names: string) => `Joined with what your brain had: ${names}.`,
  left: { repeated: (names: string) => `Repeated, so that row stays only in Notion: ${names}.`, no: (names: string) => `Stays only in Notion: ${names}.` },
  waiting: (names: string) => `Waits for your answer: ${names}.`,
  failed: (name: string, reason: string) => `Couldn't be taken in, so it waits: ${name} (${reason}).`,
  more_failed: (n: number) => `And ${n} more.`,
  other_list: (list: string) => (list === "" ? "Nothing of that list waits any more, so I took nothing in now.\n" : `That list has changed since you saw it, so I took nothing in. This is the list now:\n\n${list}`),
  finished: "Something was cut last time, and I finished it first:",
  kept_as_changed: (paths: string) => `You had changed this since, so I left it as it is: ${paths}.`,
  planning_on: "Your brain now uses Goals.",
  nothing: "Nothing to take in.",
  undo: (n: number) => `To take it out again: undo ${n}.`,
  removed: (n: number) => `Out of your brain again: ${n} ${n === 1 ? "note" : "notes"}.`,
  ask_changed: (names: string, count: number, n: number) => `You have changed ${names} since. Undo ${n} takes ${count === 1 ? "it" : "them"} out too, with what you wrote there. Your brain's history keeps it. Do I go on? (yes / no)`,
  changed: (names: string) => `You had changed ${names}. What you wrote there is kept in your brain's history.`,
  unlinked: (names: string) => `No longer joined with Notion: ${names}.`,
  lifecycle: (property: string, names: string) => `${property} keeps the value it had in your Notion: ${names}.`,
  kept: (names: string) => `Stays, because something else needs it: ${names}.`,
  still_joined: (names: string) => `Still joined with Notion, since your brain wrote in that row: ${names}.`,
  planning_off: "Your brain no longer uses Goals.",
  untouched: `Your Notion is as it was. Those rows don't come in again unless you say "show me again what stayed in Notion".`,
  already_undone: (n: number) => `Undo ${n} was already done.`,
  no_entry: (n: number) => `There is no undo ${n}.`,
  again: (n: number) => (n === 0 ? "Nothing stayed only in Notion.\n" : `${n} ${n === 1 ? "row" : "rows"} will be in the list the next time I read your Notion.\n`),
  unreadable: (path: string, problem: string) => `${path} ${problem}. It holds what came in from your Notion and what you left there: put it back from Git`,
}, {
  heading: (n) => (n === 1 ? "En tu Notion hay 1 cosa que todavía no está en tu cerebro." : `En tu Notion hay ${n} cosas que todavía no están en tu cerebro.`),
  cannot_tell: "No puedo distinguir lo que escribiste tú de lo que escribió ChatGPT o Claude, así que échale un ojo antes.",
  quoted: (title) => `«${title}»`,
  type: { org: "organización", domain: "dominio", area: "área", goal: "objetivo", person: "persona", project: "proyecto" },
  types: { org: "Organizaciones", domain: "Dominios", area: "Áreas", goal: "Objetivos", person: "Personas", project: "Proyectos" },
  count: { org: count("organización", "organizaciones"), domain: count("dominio", "dominios"), area: count("área", "áreas"), goal: count("objetivo", "objetivos"), person: count("persona", "personas"), project: count("proyecto", "proyectos") },
  new_ones: (n) => `Nuevo (${n})`,
  of_type: (type, names, more) => `  ${type}: ${names}${more > 0 ? `, y ${more} más` : ""}`,
  kinds: { same_name: (n) => `Está dos veces (${n})`, near_name: (n) => `¿Es lo mismo, o son dos cosas? (${n})`, lacks: (n) => `Le falta algo (${n})`, name_too_long: (n) => `Todavía no puede entrar (${n})` },
  numbered: (n, line) => `  ${n}. ${line}`,
  times: (title, type, times, also) => `${title} (${type}) está ${times === 2 ? "dos veces" : `${times} veces`}${also === null ? "" : `, también como ${also}`}: entra una y ${times === 2 ? "la otra se queda" : "las otras se quedan"} en Notion.`,
  in_brain: (title, type, joins, others, also) => `${title} (${type}) ya está en tu cerebro${also === null ? "" : `, y en Notion está también como ${also}`}: ${joins ? `uno las dos cosas${others === 0 ? "" : `, y ${others === 1 ? "la otra fila se queda" : "las otras filas se quedan"} en Notion`}` : `${others === 0 ? "esa fila se queda" : "esas filas se quedan"} en Notion`}.`,
  pair: (one, other, type, brain) => `${one} y ${other ?? "algo"}${brain ? " de tu cerebro" : ""} (${type})`,
  too_long: (title, type, most) => `${title} (${type}). Su nombre tiene más de ${most} caracteres: acórtalo en Notion y saldrá en la próxima lista.`,
  asks: (title, type, question) => `${title} (${type}). ${question}`,
  lacks: { why: "¿Por qué lo quieres?", area: "¿En qué área va?", area_stays: (area) => `Con un sí no entra su área, ${area}. ¿En qué área va?` },
  more: (n) => `  Y ${n} más: di «muéstrame todo».`,
  yes: ({ fresh, one_of_each, joined }, waits) => {
    const enter = [...(fresh ? ["lo nuevo"] : []), ...(one_of_each ? ["una de cada cosa que está dos veces"] : [])];
    const come = [...(enter.length === 0 ? [] : [`${enter.length === 1 ? "entra" : "entran"} ${enter.join(" y ")}`]), ...(joined ? ["se une lo que ya tenías"] : [])];
    return `${come.length === 0 ? "Nada de esto entra por sí solo." : `Di «sí» y ${come.join(", y ")}.`}${!waits ? "" : come.length === 0 ? " Lo que tiene una pregunta espera tu respuesta." : " Lo demás espera tus respuestas."}`;
  },
  how: (examples, others) => `Responde ${others ? "a lo demás " : ""}por número${examples.length === 0 ? "" : `, por ejemplo ${listed(examples, "o")}`}.`,
  example_pair: (n, answer) => `«${n} ${PAIR_EXAMPLES.es[answer]}»`,
  example_area: (n, area) => `«${n} ${area}»`,
  no: "Para cambiar algo, dime su nombre o su número. Con «no» todo se queda en Notion. Tu Notion no cambia con ninguna de las dos respuestas.",
  goals_on: "Si entra un objetivo, tu cerebro empieza a usar Objetivos.",
  names: (names, more) => `${names}${more > 0 ? `, y ${more} más` : ""}`,
  taken: (counts) => `Entró desde tu Notion: ${counts}. Cada nota dice que vino de Notion.`,
  linked: (names) => `Unido con lo que ya tenía tu cerebro: ${names}.`,
  left: { repeated: (names) => `Repetido, así que esa fila se queda solo en Notion: ${names}.`, no: (names) => `Se queda solo en Notion: ${names}.` },
  waiting: (names) => `Espera tu respuesta: ${names}.`,
  failed: (name, reason) => `No pudo entrar, así que espera: ${name} (${reason}).`,
  more_failed: (n) => `Y ${n} más.`,
  other_list: (list) => (list === "" ? "De esa lista ya no espera nada, así que ahora no metí nada.\n" : `Esa lista ha cambiado desde que la viste, así que no metí nada. Esta es la lista ahora:\n\n${list}`),
  finished: "La última vez algo se cortó, y lo terminé primero:",
  kept_as_changed: (paths) => `Habías cambiado esto después, así que lo dejé como está: ${paths}.`,
  planning_on: "Tu cerebro ya usa Objetivos.",
  nothing: "No hay nada que traer.",
  undo: (n) => `Para sacarlo otra vez: deshaz ${n}.`,
  removed: (n) => `Fuera de tu cerebro otra vez: ${n} ${n === 1 ? "nota" : "notas"}.`,
  ask_changed: (names, count, n) => `Has cambiado ${names} desde entonces. Deshacer ${n} también ${count === 1 ? "lo saca" : "los saca"}, con lo que escribiste ahí. El historial de tu cerebro lo guarda. ¿Sigo? (sí / no)`,
  changed: (names) => `Habías cambiado ${names}. Lo que escribiste ahí sigue en el historial de tu cerebro.`,
  unlinked: (names) => `Ya no está unido con Notion: ${names}.`,
  lifecycle: (property, names) => `${property} se queda con el valor que tenía en tu Notion: ${names}.`,
  kept: (names) => `Se queda, porque otra cosa lo necesita: ${names}.`,
  still_joined: (names) => `Sigue unido con Notion, porque tu cerebro escribió en esa fila: ${names}.`,
  planning_off: "Tu cerebro ya no usa Objetivos.",
  untouched: "Tu Notion está como estaba. Esas filas no vuelven a entrar, salvo que digas «muéstrame otra vez lo que se quedó en Notion».",
  already_undone: (n) => `Deshacer ${n} ya estaba hecho.`,
  no_entry: (n) => `No hay ningún «deshaz ${n}».`,
  again: (n) => (n === 0 ? "Nada se quedó solo en Notion.\n" : `${n} ${n === 1 ? "fila estará" : "filas estarán"} en la lista la próxima vez que lea tu Notion.\n`),
  unreadable: (path, problem) => `${path} ${problem}. Guarda lo que entró desde tu Notion y lo que dejaste allí: recupéralo de Git`,
});
