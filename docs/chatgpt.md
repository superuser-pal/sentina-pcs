# Claude or ChatGPT with your brain in Notion (optional)

Claude Code or Codex runs your brain. You can also use your brain from the Claude or ChatGPT app, in an ordinary chat or on your phone: you connect the app to Notion and paste **one text** in its instructions. You don't need this, and nothing in your brain depends on it (decision [0101](../decisions/0101-where-notion-ai-and-the-brain-each-write.md) §8.5).

**Only want the app to know the background of your work?** You don't need this page's connection: say "make my context pack for ChatGPT" (or "for Claude") to your agent and upload the file it makes ([A context pack for ChatGPT or Claude](setup.md#a-context-pack-for-chatgpt-or-claude)). Claude Desktop can also read your brain directly, [through an extension](setup.md#your-brain-in-claude-desktop).

Every claim here about an app comes from the page it links, read on **2026-12-27**. Nobody has tried these steps in the apps yet.

**What the app can and can't do here:**
- It sees **your Notion space**, not your brain folder: it answers from what the brain has published to Notion, which can lag your brain until the next publish.
- It **writes only in Notion**. What you save for your brain lands in your Inbox, and your brain takes it in at the next catch-up, as it does with your own captures.
- If it changes a value the brain owns (a Brief, a key fact), the brain doesn't take that as your correction: your next session asks you about it (decision 0101 §4).

## What you need

- **Notion's connection,** which works on every Notion plan, Free included, for members of the space and not for guests ([Notion](https://developers.notion.com/guides/mcp/get-started-with-mcp)). Notion's Free plan has a limit: a one-person workspace made since 23 November 2026 can create [5,000 blocks in its lifetime](https://developers.notion.com/reference/workspace-block-limits), and [what an app adds there counts](https://www.notion.com/help/understanding-block-usage), as what your brain publishes does ([what that means](setup.md#the-free-plans-limit)).
- **Claude:** any plan. [Connectors](https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities) are for all users, on the web, the desktop app and the phone.
- **ChatGPT:** Notion is [a plugin there](https://help.openai.com/en/articles/12532955-notion-app-and-setup-in-chatgpt). [Plugins](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt) are on the web, the desktop app and the phone. OpenAI's page says that having it depends on your plan and your workspace, and names no plan, so whether yours has it isn't known until you look.
- **On a work account,** an administrator may have to allow Notion first, in either app.

## 1. Connect the app to Notion

Sign in to the workspace that holds your brain.

- **Claude:** **Customize**, then **Connectors** (or **Plugins**). Find Notion, connect it and sign in ([Claude's steps](https://claude.com/docs/connectors/getting-started)).
- **ChatGPT:** **Settings**, then **Plugins**. Find Notion, choose **Connect** or **Install plugin**, and sign in ([OpenAI's steps](https://help.openai.com/en/articles/12532955-notion-app-and-setup-in-chatgpt)).

## 2. Paste the text

1. In your brain, say to your agent: **"give me the text for ChatGPT"**, or "for Claude". It is the same text, with the links to your own Brain Data and Inbox filled in, in English or in Spanish. ([Where it comes from](../.agents/skills/brain-connect-notion/references/apps.md).)
2. Paste it in the app's instructions for every chat. If something is already there, keep it and paste below.
   - **Claude:** **Settings**, then **Your Claude** (or **Account**), under **Instructions** ([Claude's page](https://support.claude.com/en/articles/10185728-use-claude-s-personalization-features)).
   - **ChatGPT:** **Settings**, then **Personalization**, then **Custom instructions**. On a phone, **Settings**, then **Customize ChatGPT** ([OpenAI's page](https://help.openai.com/en/articles/8096356-chatgpt-custom-instructions)).

**What it tells the app:**
- where your brain is, and to use no other database of the same name;
- to show you each change and wait for your yes, even if the app doesn't ask;
- what it may change after that yes: a task's Status and Due, a project's Status, Priority and Dates, and a new row in your Inbox;
- to add a task when you ask for one, after your yes, with its Name, and the Due date and Project if you give them. It never makes tasks from a meeting: your brain already makes those, once, when it takes the meeting in, and they would come twice;
- to touch nothing else: no ticked boxes, nothing moved or deleted;
- to save nothing about your brain in Notion's memory. [Notion's own setup prompt](https://developers.notion.com/prompts/setup) (version 0.0.7) asks an app to keep your decisions and documents in Notion, so this text says that it wins.

**It is under 1,500 characters,** the most that ChatGPT's custom instructions hold [on Free and Go](https://help.openai.com/en/articles/8096356-chatgpt-custom-instructions). If you also keep the short context pack there, both may not fit: make a project in the app and paste this text in the project's instructions. It then works in that project's chats only.

**It leaves your agents alone.** ChatGPT keeps your personal instructions [in Codex's global `AGENTS.md` too](https://learn.chatgpt.com/docs/personalize). Whether Claude Code reads Claude's isn't documented. So the text tells an agent working in a folder with your brain's rules to follow those.

**A task you add this way is yours,** like one you type in Notion yourself: your brain reads it with your other tasks and never matches it by its name to one it made. If you give a Project and no Area, the next catch-up fills in the Area. So ask for the task or save the note, not both for the same thing: a to-do in a note you save for your brain can become a task as well.

## 3. Have the app ask you too

**The text can't force anything.** It asks the app to follow your rules, and an app can get one wrong. The connection acts [with your full Notion permissions](https://www.notion.com/help/notion-mcp): it can reach everything you can, not only your brain. So read each change before you say yes, and set the app to ask as well:

- **Claude:** in **Connectors**, open Notion and its **Permissions**, and choose **Always ask** for each tool that changes something. Claude's page says it is built to ask before each use of that tool in every mode, that research doesn't fully support it yet, and that not every account has it. When it asks, choose **Allow once**: **Always allow**, picked in a chat or on your phone, [overrides Always ask](https://claude.com/docs/cowork/safety). With **Needs approval**, Claude's Auto mode [can run the tool without asking you](https://claude.com/docs/cowork/safety).
- **ChatGPT:** in **Settings**, then **Plugins**, open Notion, then **Permission**, and choose **Allow read-only tools**: OpenAI's page says that it reads without asking and asks before making changes, unless a rule of your workspace or account says otherwise. Its default, Allow low-risk tools, [approves some actions by itself](https://help.openai.com/en/articles/20001495-managing-app-permissions-in-chatgpt).

To stop, delete the text and disconnect Notion in the app.

## 4. Try it

In a new chat, ask **"What is due today in my brain?"** It should list only tasks from the Tasks database under your Brain Data. If it shows a task from another space or template, say so in the chat, and check the links in the text. If your tasks are in a database of your own, or you don't use Tasks, the text leaves tasks out: ask "Which projects are active in my brain?" instead.

Then say **"Save this for my brain: …"**, and, with tasks in the text, **"Add a task: …"**. Each time it should show you the row first and wait for your yes.

Moved to a new Notion space? The links are old: ask your agent for the text again and paste it in place of the one before.

## The daily skills, in a ChatGPT project (optional)

ChatGPT can also run Notion Brain Assistant's skills, "prep my 3pm", "what's due today", "tidy that capture", from their one text, [notion/brain-assistant.md](../notion/brain-assistant.md). They need a project of their own, whose instructions [win over the ones for every chat](https://help.openai.com/en/articles/10169521-projects-in-chatgpt).

1. Download Notion Brain Assistant's text for your version: open `https://github.com/superuser-pal/ultimate-brain/blob/v<version>/notion/brain-assistant.md`, with `<version>` what `brain --version` prints (for example `v0.17.0`), and choose **Download raw file**.
2. In ChatGPT, create a project named **Ultimate Brain**, and add that file to it.
3. In the project's settings, paste these instructions, with your own link in place of `<link to Brain Data>` (open Brain Data from your space's top page, ••• → Copy link):

   ```text
   Follow the Instructions section of brain-assistant.md as your rules, except its lines about being a Custom Agent and about buttons. My Ultimate Brain is the Notion page Brain Data at <link to Brain Data>: read only the databases under it, through the Notion app, never a database with the same name elsewhere in my workspace. When I name a skill, or say what it does ("prep my 3pm" is Prep, "what's due today" is Today, "tidy that capture" is Tidy capture), follow that skill's text from the Skills section of brain-assistant.md, step by step. Before you change any page or property, show me the change and wait for my yes. Never create Tasks from a meeting. Save nothing to Notion's memory.
   ```

When you upgrade Ultimate Brain, download `brain-assistant.md` again for the new version and replace the project's file.
