export type TechOffer = {
  slug: string;
  title: string;
  dollars: number | null;
  description: string;
  purchase: "fixed" | "quote";
  interval?: "month" | "hour";
};
type Row = [slug: string, title: string, dollars: number | null, description: string, purchase?: "fixed" | "quote", interval?: "month" | "hour"];
const offer = ([slug, title, dollars, description, purchase = "fixed", interval]: Row): TechOffer => ({slug, title, dollars, description, purchase, interval});
const group = (name: string, rows: Row[]) => ({name, offers: rows.map(offer)});
export const technologyGroups = [
  group("AI assistant & agent installation", [
    ["chatgpt-account","ChatGPT account setup & personalization",75,"Configure one eligible account, preferences and basic features."],
    ["chatgpt-training","ChatGPT setup & private training",99,"Guided account setup and a beginner-friendly 60-minute lesson."],
    ["chatgpt-dot","ChatGPT Dot setup & personalization",149,"Configure an eligible customer's Dot, preferences, instructions and supported connections; availability depends on their account."],
    ["personal-assistant","Personal AI assistant",149,"Set up one personal assistant with custom instructions and basic task workflows."],
    ["custom-gpt","Custom GPT creation",199,"Design and configure one custom GPT using customer-provided instructions and materials."],
    ["claude","Claude setup & training",99,"Set up one customer-owned Claude account and teach practical workflows."],
    ["perplexity","Perplexity setup & training",99,"Set up one account and demonstrate research workflows."],
    ["gemini","Gemini setup & training",99,"Configure an eligible account and explain Google productivity workflows."],
    ["copilot","Microsoft Copilot setup & training",99,"Configure an eligible account and demonstrate supported Microsoft workflows."],
    ["agent-role","AI agent role & personality configuration",149,"Define one agent's responsibilities, tone, escalation rules and instructions."],
    ["agent-memory","AI agent memory & knowledge setup",199,"Organize approved customer materials and configure supported memory settings."],
    ["agent-training","AI agent business training",249,"Develop one agent's business instructions, policies and example scenarios."],
    ["agent-connections","AI agent tool & application connections",199,"Scope and configure supported connections; permissions and subscriptions must be approved.", "quote"],
    ["custom-agent","Custom AI business agent setup",299,"Define one agent's workflow, instructions and acceptance criteria; confirm implementation scope first.", "quote"],
    ["openclaw","OpenClaw agent installation",399,"Install and configure one self-hosted agent after compatibility and hosting review.", "quote"],
    ["openrouter","OpenRouter configuration",149,"Configure model access and usage limits for a supported installation.", "quote"],
    ["ai-troubleshooting","Existing AI agent troubleshooting",125,"One hour of guided diagnosis; additional remediation quoted separately.", "fixed","hour"],
    ["ai-workforce","Complete AI workforce configuration",999,"Plan roles and handoffs for multiple agents; integrations and deployment quoted after review.", "quote"],
  ]),
  group("AI assistants for your business", [
    ["executive-assistant","Executive AI assistant",299,"Configure an assistant for calendars, priorities, drafts and follow-ups using supported tools.", "quote"],
    ["receptionist","AI receptionist",399,"Scope a customer inquiry, intake and routing assistant; no guaranteed autonomous operation.", "quote"],
    ["sales-assistant","AI sales assistant",399,"Prepare quote and lead follow-up workflows with human approval controls.", "quote"],
    ["marketing-assistant","AI marketing assistant",299,"Create a configured assistant for content planning, campaigns and drafts.", "quote"],
    ["administrative-assistant","AI administrative assistant",299,"Configure document, record and repetitive office workflows.", "quote"],
    ["research-assistant","AI research assistant",199,"Set up a research assistant with search, sourcing and review instructions."],
    ["website-chatbot","AI website customer service chatbot",399,"Scope and configure a chatbot using approved knowledge and escalation paths.", "quote"],
    ["knowledge-base","Business AI knowledge base",299,"Organize one approved collection of company FAQs, policies and procedures."],
    ["workflow-automation","Business workflow automation",499,"Scope one recurring workflow with tests and documented handoffs.", "quote"],
  ]),
  group("Computer & digital office setup", [
    ["bring-device","Bring your device — leave AI ready",99,"One appointment for basic AI app setup on a supported laptop, tablet or phone."],
    ["computer-setup","New computer setup",99,"Basic setup of one laptop or desktop; excludes hardware repair and data recovery."],
    ["tablet-setup","iPad & tablet setup",79,"Basic configuration of one supported tablet."],
    ["software-install","Software installation",49,"Install one supported application using a customer-owned license."],
    ["email-config","Email configuration",75,"Configure one existing email account on one device."],
    ["password-manager","Password manager setup",75,"Guide the customer through setup; they retain control of passwords and recovery keys."],
    ["cloud-backup","Cloud storage & backup configuration",99,"Configure a supported backup account with customer consent."],
    ["remote-office","Remote office setup",199,"Set up a basic digital workspace on one supported device."],
    ["file-organization","Digital file organization",149,"One guided session to organize selected business files."],
    ["computer-support","Technology troubleshooting",95,"One hour of basic software/device troubleshooting.", "fixed","hour"],
  ]),
  group("Business startup services", [
    ["business-email","Professional business email setup",99,"Configure one business mailbox; domain and hosting fees are separate."],
    ["domain-registration","Domain registration assistance",49,"Help select and configure a domain; customer pays registrar separately."],
    ["google-profile","Google Business Profile setup",149,"Assist with one eligible listing and owner-controlled verification."],
    ["business-phone","Business phone system setup",149,"Configure a supported business line; carrier charges separate.", "quote"],
    ["digital-card","Digital business card",49,"Create one digital business card with supplied contact details."],
    ["branding","Business logo & branding package",199,"Create a starter logo and brand direction with customer approval."],
    ["appointments","Online appointment scheduling",149,"Configure one appointment type on a supported booking platform."],
    ["forms","Digital forms & intake templates",149,"Create one digital intake form or format an existing customer-supplied agreement; no legal drafting."],
    ["esign","Electronic signature setup",99,"Set up a supported e-signature workflow using customer-provided documents."],
    ["digital-business","Complete digital business startup",799,"Scope a new business's basic online presence and digital office.", "quote"],
  ]),
  group("Website & e-commerce services", [
    ["landing-page","Professional landing page",299,"Scope a single-page website with one revision and client-provided content.", "quote"],
    ["business-website","Small business website",699,"Scope a simple informational website and launch plan.", "quote"],
    ["storefront","Online storefront",999,"Scope a store with checkout and initial catalog configuration.", "quote"],
    ["website-redesign","Website redesign",599,"Review and scope a refresh of an existing site.", "quote"],
    ["website-support","Website troubleshooting",125,"One hour of website diagnosis; fixes beyond that are quoted.", "fixed","hour"],
    ["paypal-integration","PayPal checkout integration",199,"Scope supported PayPal checkout configuration using customer-owned merchant credentials.", "quote"],
    ["stripe-integration","Stripe checkout integration",199,"Scope supported card checkout configuration using customer-owned merchant credentials.", "quote"],
    ["booking-system","Online booking system",299,"Scope an online booking flow and customer intake.", "quote"],
    ["chatbot-integration","Website chatbot integration",299,"Scope an existing chatbot integration on one website.", "quote"],
    ["website-hosting","Website hosting configuration",149,"Scope hosting and deployment of an eligible website.", "quote"],
    ["website-maintenance","Monthly website maintenance",99,"One month of basic maintenance, up to one hour; manually renew.", "quote","month"],
  ]),
  group("Business management systems", [
    ["crm","Customer relationship management setup",399,"Scope one CRM configuration and lead workflow.", "quote"],
    ["universal-inbox","Universal business email inbox",299,"Scope supported connected inboxes and routing.", "quote"],
    ["admin-dashboard","Business administration dashboard",799,"Scope one business dashboard with approved data sources.", "quote"],
    ["lead-management","Lead management system",399,"Scope lead capture, tracking and assignment.", "quote"],
    ["followups","Automated customer follow-ups",299,"Scope approved follow-up templates and workflows.", "quote"],
    ["missed-call","Missed-call text-back setup",199,"Scope a supported phone integration and consent-aware response workflow.", "quote"],
    ["invoicing","Digital invoicing system",199,"Scope basic invoice configuration on a supported platform.", "quote"],
    ["onboarding","Customer onboarding automation",399,"Scope a repeatable customer intake and handoff workflow.", "quote"],
    ["training-portal","Employee knowledge & training portal",499,"Scope a customer-owned training resource.", "quote"],
    ["custom-software","Custom business management software",null,"Requirements discovery and tailored implementation quote.", "quote"],
  ]),
  group("Advanced technology services", [
    ["vps","VPS server setup",299,"Scope a new server with basic secure configuration and deployment plan.", "quote"],
    ["dns","Domain & DNS configuration",99,"Scope DNS changes while preserving existing mail and verification records.", "quote"],
    ["github","GitHub repository configuration",149,"Scope a repository and access configuration.", "quote"],
    ["cloud-database","Cloud database setup",399,"Scope a database with tenant access and security requirements.", "quote"],
    ["app-deploy","Application deployment",299,"Scope deployment and validation of an existing application.", "quote"],
    ["n8n","n8n automation installation",399,"Scope a supported installation and test workflow.", "quote"],
    ["api-integration","API integration",299,"Scope one approved API integration and testing.", "quote"],
    ["server-support","Server & application diagnostics",150,"One hour of scheduled diagnostic support; not emergency recovery.", "quote","hour"],
  ]),
  group("Private training & consulting", [
    ["consultation","Business technology consultation",99,"One hour reviewing your business goals and recommending technology. Credited toward qualifying implementation packages."],
    ["automation-consult","Business automation consultation",149,"Review a business workflow and recommend an automation plan."],
    ["training-session","Private technology training",75,"One-hour beginner-friendly lesson: AI, custom assistants, everyday tasks, marketing, workflows, websites, or digital organization.", "fixed","hour"],
  ]),
  group("Packages", [
    ["business-starter","Business Starter",499,"Business email, domain configuration, Google profile assistance, digital business card, ChatGPT setup and one hour of training.", "quote"],
    ["ai-powered-business","AI-Powered Business",999,"Assistant, chatbot, knowledge base, follow-up workflows and owner training; scope confirmed first.", "quote"],
    ["digital-office","Complete Digital Office",1999,"Website, business email and phone, CRM, payment setup, AI assistant, forms, automation and training.", "quote"],
    ["personal-ai","Personal AI Setup",149,"Account configuration, personalized assistant, memory preferences, supported connections and 30-minute private training."],
    ["business-ai","Business AI Setup",499,"Two customized assistants, business knowledge, supported connections, workflow planning, testing and one hour of training.", "quote"],
    ["workforce-install","AI Workforce Installation",1499,"Up to five specialized agents, documented roles, training, integrations and acceptance testing; scope confirmed first.", "quote"],
  ]),
  group("Monthly support", [
    ["tech-essentials","Tech Essentials",49,"30 minutes of remote support during one month; renew manually.", "fixed","month"],
    ["business-support","Business Support",149,"Two hours of technology support during one month; renew manually.", "fixed","month"],
    ["ai-business-support","AI Business Support",299,"Four hours of AI and automation support during one month; scope agreed before purchase.", "quote","month"],
    ["managed-office","Managed Digital Office",599,"Eight hours of scheduled digital operations support per month.", "quote","month"],
    ["personal-ai-support","Personal AI Support",49,"30 minutes of personal AI support during one month; renew manually.", "fixed","month"],
    ["small-business-ai-support","Small Business AI Support",149,"Two hours of AI support during one month; renew manually.", "fixed","month"],
    ["ai-maintenance","AI agent maintenance & training",299,"Scope scheduled maintenance and training support per month.", "quote","month"],
    ["managed-workforce","Managed AI workforce support",499,"Scope ongoing scheduled support; no promise of 24/7 coverage.", "quote","month"],
  ]),
];
export const technologyOffers = technologyGroups.flatMap(({offers}) => offers);
export function findTechnologyOffer(slug: string) { return technologyOffers.find(o => o.slug === slug); }
export function technologyPrice(o: TechOffer) {
  return o.dollars === null ? "Custom quote" : (o.purchase === "quote" ? "From " : "") + "$" + o.dollars.toLocaleString("en-US") + (o.interval ? "/" + o.interval : "");
}
