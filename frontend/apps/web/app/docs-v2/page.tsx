"use client";

import { useState, useEffect } from "react";
import { X, CaretLeft, CaretRight, MagnifyingGlass } from "@phosphor-icons/react/dist/ssr";
import { SidebarNavigation } from "@/components/sidebar-navigation";
import { SidebarBottomCTA } from "@/components/sidebar-bottom-cta";
import { DocumentationTabs, DocumentationTabPanel } from "@/components/documentation-tabs";
import { SectionLabel, PageHeader, PageDescription, ContentSection } from "@/components/documentation-elements";
import { VerticalStepper } from "@/components/vertical-stepper";
import { TableOfContents, useTableOfContents } from "@/components/table-of-contents-v2";
import { Logo } from "@/components/logo";
import { cn } from "@nairacloud/ui";

const tabs = [
  { label: "Guide", value: "guide", icon: <span className="text-accent">▸</span> },
  { label: "Reference", value: "reference" },
  { label: "Examples", value: "examples" },
  { label: "Changelog", value: "changelog" },
];

const stepperSteps = [
  {
    number: 1,
    title: "Create Project",
    description: "Initialize a new project with the CLI tool",
    completed: true,
    content: (
      <div className="bg-control border border-border rounded-md p-4 text-sm font-mono text-text-secondary">
        npx create-app my-project --template=minimal
      </div>
    ),
  },
  {
    number: 2,
    title: "Configure Environment",
    description: "Set up environment variables and configuration files",
    completed: true,
    content: (
      <div className="bg-control border border-border rounded-md p-4 text-sm font-mono text-text-secondary">
        cp .env.example .env.local<br />
        # Edit .env.local with your credentials
      </div>
    ),
  },
  {
    number: 3,
    title: "Run Development Server",
    description: "Start the development server with hot reload",
    active: true,
    content: (
      <div className="bg-control border border-border rounded-md p-4 text-sm font-mono text-text-secondary">
        npm run dev<br />
        # Server running at http://localhost:3000
      </div>
    ),
  },
  {
    number: 4,
    title: "Deploy to Production",
    description: "Deploy your application to the platform",
    content: (
      <div className="bg-control border border-border rounded-md p-4 text-sm font-mono text-text-secondary">
        npx deploy --prod<br />
        # https://my-project.vercel.app
      </div>
    ),
  },
];

export default function DocumentationPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("guide");
  const [isMobile, setIsMobile] = useState(false);
  const tocItems = useTableOfContents();

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 1024);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  return (
    <div className="min-h-screen bg-bg text-text">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        >
          <div
            className="fixed inset-y-0 left-0 w-72 bg-sidebar border-r border-border shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-full flex-col">
              <div className="flex h-12 items-center justify-between border-b border-border px-4">
                <Logo size="md" />
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="p-2 rounded-md text-text-muted hover:text-text hover:bg-control transition-colors"
                  aria-label="Close navigation"
                >
                  <X size={20} weight="duotone" />
                </button>
              </div>
              <SidebarNavigation />
              <SidebarBottomCTA />
            </div>
          </div>
        </div>
      )}

      {/* Main Layout */}
      <div className="min-h-screen">
        <div className="mx-auto flex max-w-[88rem]">
          {/* Left Sidebar - Desktop Only */}
          <aside
            className={cn(
              "hidden lg:block fixed lg:static top-0 left-0 z-30 w-64 h-[calc(100vh)] border-r border-border bg-sidebar",
              "flex flex-col transition-transform duration-200 ease-out"
            )}
          >
            <div className="flex h-full flex-col">
              <div className="flex h-12 items-center justify-between border-b border-border px-4">
                <Logo size="sm" />
              </div>
              <SidebarNavigation />
              <SidebarBottomCTA />
            </div>
          </aside>

          {/* Center - Article */}
          <main
            className={cn(
              "flex-1 min-w-0 lg:ml-64",
              isMobile && sidebarOpen && "lg:ml-0"
            )}
          >
            <article className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
              <div className="rounded-lg border border-border-faint bg-main p-4 md:p-6 lg:p-8 elev-1">
                {/* Documentation Tabs */}
                <DocumentationTabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

                {/* Page Header */}
                <div className="mt-8 mb-12">
                  <SectionLabel>Getting Started</SectionLabel>
                  <PageHeader title="Build Better Products Faster" />
                  <PageDescription
                    description="Learn how to build, deploy, and scale modern web applications with our comprehensive platform. This guide walks you through the essential steps to get your first project up and running."
                  />
                </div>

                {/* Documentation Tab Panels */}
                <DocumentationTabPanel value="guide" activeTab={activeTab}>
                  {/* Vertical Stepper */}
                  <ContentSection id="getting-started">
                    <h2 className="text-xl font-semibold text-text mb-6">Getting Started Steps</h2>
                    <VerticalStepper steps={stepperSteps} />
                  </ContentSection>

                  <ContentSection id="project-structure">
                    <h2 className="text-xl font-semibold text-text mb-4">Project Structure</h2>
                    <p className="text-text-secondary mb-4">
                      Understanding the project structure helps you navigate and organize your code effectively.
                    </p>
                    <div className="bg-control border border-border rounded-md overflow-hidden font-mono text-sm">
                      <div className="bg-surface border-b border-border px-4 py-2 text-[10px] font-medium text-text-muted uppercase tracking-wider">
                        my-project/
                      </div>
                      <pre className="p-4 text-text-secondary overflow-x-auto">
{`├── app/                    # Application routes
│   ├── (auth)/            # Auth route group
│   ├── api/               # API routes
│   └── page.tsx           # Home page
├── components/            # Reusable components
├── lib/                   # Utilities & configs
├── public/                # Static assets
├── .env.local             # Environment variables
├── package.json
└── tsconfig.json`}
                      </pre>
                    </div>
                  </ContentSection>

                  <ContentSection id="next-steps">
                    <h2 className="text-xl font-semibold text-text mb-4">Next Steps</h2>
                    <ul className="space-y-3 text-text-secondary">
                      <li className="flex items-center gap-2">
                        <span className="text-accent">→</span>
                        <a href="/docs/configuration" className="hover:text-accent transition-colors">Configuration Guide</a>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="text-accent">→</span>
                        <a href="/docs/authentication" className="hover:text-accent transition-colors">Authentication Setup</a>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="text-accent">→</span>
                        <a href="/docs/deployment" className="hover:text-accent transition-colors">Deployment Guide</a>
                      </li>
                    </ul>
                  </ContentSection>
                </DocumentationTabPanel>

                <DocumentationTabPanel value="reference" activeTab={activeTab}>
                  <ContentSection>
                    <h2 className="text-xl font-semibold text-text mb-4">API Reference</h2>
                    <p className="text-text-secondary mb-6">Complete API documentation for all endpoints.</p>
                    <div className="space-y-3">
                      {["GET /api/users", "POST /api/users", "GET /api/users/:id", "PATCH /api/users/:id", "DELETE /api/users/:id"].map((endpoint) => (
                        <div key={endpoint} className="flex items-center gap-3 p-3 bg-control border border-border rounded-md">
                          <span className="px-2 py-1 text-[10px] font-semibold text-accent-fg bg-accent rounded-md">
                            {endpoint.split(" ")[0]}
                          </span>
                          <code className="font-mono text-sm text-text-secondary flex-1">{endpoint.split(" ")[1]}</code>
                        </div>
                      ))}
                    </div>
                  </ContentSection>
                </DocumentationTabPanel>

                <DocumentationTabPanel value="examples" activeTab={activeTab}>
                  <ContentSection>
                    <h2 className="text-xl font-semibold text-text mb-4">Code Examples</h2>
                    <p className="text-text-secondary mb-6">Common patterns and best practices.</p>
                    <div className="space-y-4">
                      <div className="bg-control border border-border rounded-md p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] font-medium text-text-muted">TypeScript</span>
                        </div>
                        <pre className="text-sm text-text-secondary overflow-x-auto font-mono">
{`// Type-safe API client
const client = createClient({
  baseUrl: process.env.API_URL,
});

const users = await client.users.list();
const user = await client.users.get("123");`}
                        </pre>
                      </div>
                      <div className="bg-control border border-border rounded-md p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] font-medium text-text-muted">React</span>
                        </div>
                        <pre className="text-sm text-text-secondary overflow-x-auto font-mono">
{`// Server component with data fetching
export default async function UserProfile({ id }) {
  const user = await getUser(id);
  
  return (
    <div className="prose">
      <h1>{user.name}</h1>
      <p>{user.email}</p>
    </div>
  );
}`}
                        </pre>
                      </div>
                    </div>
                  </ContentSection>
                </DocumentationTabPanel>

                <DocumentationTabPanel value="changelog" activeTab={activeTab}>
                  <ContentSection>
                    <h2 className="text-xl font-semibold text-text mb-4">Changelog</h2>
                    <div className="space-y-6">
                      {["v1.2.0", "v1.1.0", "v1.0.0"].map((version) => (
                        <div key={version} className="border-t border-border pt-6">
                          <div className="flex items-baseline gap-3 mb-3">
                            <span className="text-sm font-semibold text-accent">{version}</span>
                            <time className="text-[11px] text-text-muted">March 15, 2024</time>
                          </div>
                          <ul className="space-y-1.5 text-text-secondary text-sm">
                            <li>• Added new authentication providers</li>
                            <li>• Improved database migration performance</li>
                            <li>• Fixed edge function cold starts</li>
                          </ul>
                        </div>
                      ))}
                    </div>
                  </ContentSection>
                </DocumentationTabPanel>
              </div>
            </article>
          </main>

          {/* Right Sidebar - Table of Contents */}
          <aside className={cn("hidden lg:block fixed lg:static w-72", isMobile && "hidden")}>
            <TableOfContents items={tocItems} />
          </aside>
        </div>
      </div>
    </div>
  );
}