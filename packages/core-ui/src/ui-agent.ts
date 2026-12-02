import { createAgent, registerTools } from "@ui-sdk/react/agent";

type UiAgent = ReturnType<typeof createAgent>;

type StartUiAgentOptions = {
  exposeOnWindow?: boolean;
};

let agent: UiAgent | null = null;

// The bridge has no destroy, so one instance lives for the page. Steps on
// `data-agent-confirm` controls are refused until the app has a confirm UI.
function getUiAgent(): UiAgent {
  agent ??= createAgent({ allow: (step) => !step.confirm });

  return agent;
}

function startUiAgent({ exposeOnWindow = false }: StartUiAgentOptions = {}): () => void {
  const bridge = getUiAgent();

  if (exposeOnWindow) {
    Object.assign(window, { uiAgent: bridge });
  }

  return registerTools(bridge, { allow: () => true });
}

export { createAgent, startUiAgent };
