import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { SiteContent } from "../cms";
import { defaultContent } from "./default-content";

type ContentContextValue = {
  content: SiteContent;
  setContent: (content: SiteContent) => void;
};

const ContentContext = createContext<ContentContextValue>({
  content: defaultContent,
  setContent: () => undefined,
});

export function ContentProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState(defaultContent);

  useEffect(() => {
    let active = true;
    fetch("/api/content", { headers: { accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Content request failed with HTTP ${response.status}`);
        const result = (await response.json()) as { content?: SiteContent };
        if (!result.content) throw new Error("Content response is missing its content object");
        if (active) setContent(result.content);
      })
      .catch((error: unknown) => {
        console.error("Could not load CMS content; using the bundled site content.", error);
      });
    return () => {
      active = false;
    };
  }, []);

  return <ContentContext.Provider value={{ content, setContent }}>{children}</ContentContext.Provider>;
}

export function useContent() {
  return useContext(ContentContext);
}
