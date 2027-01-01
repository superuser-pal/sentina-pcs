# Connect your agent to Notion

The agent reads and writes Notion through a Notion MCP server (decision 0015). Give the user the steps for the agent they use **and the way they use it**: most have only the app and no terminal. When you can't tell which, ask "Are you using the app, or a terminal?" Give one list, never both.

**Hosted Notion MCP (recommended).** Notion runs it; the user signs in with their Notion account, and the agent can reach what that account can.

In the **Claude app** ([Claude's page](https://code.claude.com/docs/en/desktop)); the names of the menu can change, so say what to look for:

> 1. Click the + beside the box where you write.
> 2. Choose "Add connectors", or "Connectors" and then "Browse connectors". If you see neither, click "Plugins" in the bar on the left.
> 3. Find Notion, add it, and sign in with your Notion account.

In the **ChatGPT app** ([OpenAI's page](https://learn.chatgpt.com/docs/extend/mcp)):

> 1. Open Settings, then "MCP servers", then "Add server".
> 2. Name it notion, choose `Streamable HTTP`, and paste this address: https://mcp.notion.com/mcp
> 3. Save, choose "Restart", then "Authenticate", and sign in with your Notion account.

In a **terminal**, run by the user in their own, then the agent is started again in the brain folder:
- **Claude Code:** `claude mcp add --transport http notion https://mcp.notion.com/mcp`, then in Claude Code run `/mcp`, choose notion and sign in.
- **Codex:** add to `~/.codex/config.toml`:
  ```toml
  [mcp_servers.notion]
  url = "https://mcp.notion.com/mcp"
  ```
  then run `codex mcp login notion` and sign in.

**A connection's token (access limited to Brain Data).** For users who want the agent to see only the brain's pages. Notion no longer maintains this server, so prefer the hosted one.
1. Open app.notion.com/developers/connections, choose **New connection** for the workspace, with **API token**, and copy its API token (`ntn_…`) from its **Configuration** tab.
2. Open **Brain Data** → `•••` → **Connections** → **Add connection**, and pick it. Do the same for the **How it works** page if the user wants the agent to update it.
3. Add the server, with the token in place of `ntn_…`:
   - **Claude Code:** `claude mcp add notion --env NOTION_TOKEN=ntn_… -- npx -y @notionhq/notion-mcp-server@2.6.1`
   - **Codex:** `codex mcp add notion --env NOTION_TOKEN=ntn_… -- npx -y @notionhq/notion-mcp-server@2.6.1`

The version is fixed. For one added earlier without a version, remove it (`claude mcp remove notion` or `codex mcp remove notion`) and add it again.

The token is a password: the user types it in their own terminal, never in the chat.
