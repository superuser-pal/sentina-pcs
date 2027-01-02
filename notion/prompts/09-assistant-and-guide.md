# Prompt 9 — The skills and the How it works page

Before: [Prompt 7](07-spaces-views.md) (or the optional [Prompt 8](08-navigation.md)). Afterwards: "After building" in [../CHECKLIST.md](../CHECKLIST.md).

This puts on System the database **Skills** with its six skills, which any AI connected to your Notion can follow, and the user guide on **How it works** (docs/notion-space-design.md §5, §10). The published template carries both.

## 1 · The database (your agent)

Paste into your agent:

```text
On the page "System", create one full-page database named "Skills" with exactly two properties: Name (title) and Description (text). Do not add any other property, view or page. Do not create it on "Brain Data".
```

**With the Tasks module,** Tasks then takes the relation that says how a kind of task is done (0.26.0). Paste this on "Brain Data", or ask your agent for [migration 0036](../migrations/0036-to-review-who-does-it-and-a-few-fields-first.md)'s B2:

```text
In the database "Tasks", add one relation named "Process" to the database "Skills". It is one-way: "Skills" gets no property. Don't change anything else.
```

## 2 · The skills (your agent, or by hand)

Ask your agent: "publish the skills to Notion". With your yes, it creates one page in the Skills database per skill under "Skills" in [../brain-assistant.md](../brain-assistant.md), through the Notion MCP, for each skill that has no page there yet; it changes no page that is there:
- **Title:** the skill's name, in the database's title property (Name; Skill name in a space made from the template).
- **Description:** the skill's whole text block, word for word. An app follows what Description holds. The short **Description:** line above the block isn't copied.
- **Body:** empty.
- **Write minutes** is the one exception. Its Description is its **Description:** line. Write minutes has no text block there: its body is the text block of [../minutes-format.md](../minutes-format.md), the minutes prompt, word for word, so the prompt has one source.

**Through the MCP,** a Notion text property takes at most 2000 characters per item, and the minutes prompt is longer: write Description, and the block of Write minutes' body, as a list of `rich_text` items, each at most 2000 characters, cut at line ends with every line break kept (100 items at most). Each `[@Brain Data]` and `[@How it works]` is an item of its own, a page mention (`{"type": "mention", "mention": {"page": {"id": "<that page>"}}}`) of the page under your top page. Then read each page back: the items joined in order are the block, and the body is empty (Write minutes: Description is its short line, and the body joined is the minutes prompt).

Or create the six pages by hand from the same files: paste each text block into Description, and replace *[@…]* with a real @mention of that page under your top page.

**A space with Spanish names** takes its skills from [../es/brain-assistant.md](../es/brain-assistant.md), section "Skills", in the same places: the title in Nombre, the text block in Descripción, an empty body, and each `[@Datos del cerebro]` and `[@Cómo funciona]` a mention of that page. Escribir notas is the exception there: its Descripción is its **Descripción:** line, and its body the text block of [../es/minutes-format.md](../es/minutes-format.md). The prompt of part 1 is then:

```text
En la página «Sistema», crea una base de datos de página completa llamada «Skills» con exactamente dos propiedades: Nombre (título) y Descripción (texto). No añadas ninguna otra propiedad, vista ni página. No la crees en «Datos del cerebro».
```


## 3 · How it works (your agent, or by hand)

Ask your agent: "publish the user guide to the How it works page". With your yes, it writes the page through the Notion MCP. What the page takes is in [guide-pages.md](../guide-pages.md#the-two-long-guides), the one place that says it. Or paste it yourself. When a release changes the guide, do it again.

## Verify
- [ ] "Skills" is on "System", not on "Brain Data", and has only Name and Description.
- [ ] It holds six pages, one per skill: Today, Prep, Write minutes, Test my plan, Questions for someone, Research. Each has the whole text block in Description and an empty body, but Write minutes, which has its short line in Description and the minutes prompt of minutes-format.md in its body.
- [ ] In a space with Spanish names, "Skills" on "Sistema" holds the six of es/brain-assistant.md: Hoy, Preparar reunión, Escribir notas, Poner a prueba mi plan, Preguntas para alguien, Investigar.
- [ ] `node scripts/skills-pages-check.mjs <pages.json>` says "6 same" for either language: it compares the pages with the set most of their names belong to.
- [ ] "How it works" holds what guide-pages.md says, and no file name in it became a link.
