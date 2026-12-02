import type { JSX, ReactNode } from "react";

import { Card, CardDescription, CardHeader, CardTitle } from "@projects/core-ui/card";

export function ProjectCard({ children }: { children: ReactNode }): JSX.Element {
  return (
    <Card className="pt-0 transition-shadow duration-200 hover:shadow-lg motion-safe:transition-transform motion-safe:hover:-translate-y-0.5">
      {children}
    </Card>
  );
}

export function ProjectHero({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}): JSX.Element {
  return <div className={`text-foreground aspect-video border-b ${className}`}>{children}</div>;
}

type ProjectInfoProps = {
  title: string;
  tags: ReadonlyArray<string>;
  children: ReactNode;
};

export function ProjectInfo({ title, tags, children }: ProjectInfoProps): JSX.Element {
  return (
    <>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>

        <CardDescription>{children}</CardDescription>
      </CardHeader>

      <ul aria-label={`${title} tags`} className="flex flex-wrap gap-1.5 px-4">
        {tags.map((tag) => (
          <li
            key={tag}
            className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[0.65rem] font-medium"
          >
            {tag}
          </li>
        ))}
      </ul>
    </>
  );
}
