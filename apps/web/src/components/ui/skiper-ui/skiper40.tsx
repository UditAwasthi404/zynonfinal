"use client";

import Link from "next/link";
import React from "react";

import { cn } from "@/lib/utils";

type SkiperLinkProps = {
  children: React.ReactNode;
  href: string;
  className?: string;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
  title?: string;
  target?: string;
  rel?: string;
};

function ArrowUpRightGlyph({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      viewBox="0 0 10 10"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M1.004 9.166 9.337.833m0 0v8.333m0-8.333H1.004"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const Skiper40 = () => {
  return (
    <section className="h-full snap-y snap-mandatory overflow-y-scroll">
      <div className="relative flex h-full w-full flex-col items-center justify-center gap-5">
        <Link001 href="mailto:hi@skiper-ui.com">hi@skiper-ui.com</Link001>
        <Link002 href="mailto:hi@skiper-ui.com">hi@skiper-ui.com</Link002>
        <Link003 href="mailto:hi@skiper-ui.com">hi@skiper-ui.com</Link003>
        <Link004 href="mailto:hi@skiper-ui.com">hi@skiper-ui.com</Link004>
        <Link005 href="mailto:hi@skiper-ui.com">hi@skiper-ui.com</Link005>
      </div>
    </section>
  );
};

export { Link000, Link001, Link002, Link003, Link004, Link005, Skiper40 };

/**
 * Link000 — Left-to-right gradient underline sweep (internal Next.js Link)
 */
const Link000 = ({
  children,
  href,
  className,
  onClick,
  title,
}: SkiperLinkProps) => {
  return (
    <Link
      href={href}
      onClick={onClick}
      title={title}
      className={cn(
        "group relative inline-flex items-center",
        "before:pointer-events-none before:absolute before:bottom-0 before:left-0 before:h-[1.5px] before:w-full before:bg-[image:var(--z-grad-primary,linear-gradient(90deg,#ff3b42,#d71921,#9e0e14))] before:content-['']",
        "before:origin-right before:scale-x-0 before:transition-transform before:duration-300 before:ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:before:transition-none",
        "hover:before:origin-left hover:before:scale-x-100",
        className,
      )}
    >
      {children}
    </Link>
  );
};

/**
 * Link001 — Left-to-right underline sweep + upward-right arrow reveal
 */
const Link001 = ({
  children,
  href,
  className,
  onClick,
  title,
  target,
  rel,
}: SkiperLinkProps) => {
  const isExternal =
    target === "_blank" || /^https?:\/\//i.test(href) || href.startsWith("mailto:");
  const sharedClass = cn(
    "group relative inline-flex items-center",
    "before:pointer-events-none before:absolute before:bottom-0 before:left-0 before:h-[1.5px] before:w-full before:bg-[image:var(--z-grad-primary,linear-gradient(90deg,#ff3b42,#d71921,#9e0e14))] before:content-['']",
    "before:origin-right before:scale-x-0 before:transition-transform before:duration-300 before:ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:before:transition-none",
    "hover:before:origin-left hover:before:scale-x-100",
    className,
  );
  const arrow = (
    <ArrowUpRightGlyph className="ml-[0.3em] mt-[0em] size-[0.55em] translate-y-1 opacity-0 transition-all duration-300 [motion-reduce:transition-none] group-hover:translate-y-0 group-hover:opacity-100 motion-reduce:transition-none" />
  );

  if (isExternal) {
    return (
      <a
        href={href}
        target={target ?? "_blank"}
        rel={rel ?? "noopener noreferrer"}
        onClick={onClick}
        title={title}
        className={sharedClass}
      >
        {children}
        {arrow}
      </a>
    );
  }

  return (
    <Link href={href} onClick={onClick} title={title} className={sharedClass}>
      {children}
      {arrow}
    </Link>
  );
};

/**
 * Link002 — Right-to-left underline sweep + arrow reveal
 */
const Link002 = ({
  children,
  href,
  className,
  onClick,
  title,
}: SkiperLinkProps) => {
  const isExternal = /^https?:\/\//i.test(href) || href.startsWith("mailto:");
  const sharedClass = cn(
    "group relative inline-flex items-center",
    "before:pointer-events-none before:absolute before:bottom-0 before:left-0 before:h-[1.5px] before:w-full before:bg-[image:var(--z-grad-primary,linear-gradient(90deg,#ff3b42,#d71921,#9e0e14))] before:content-['']",
    "before:origin-left before:scale-x-0 before:transition-transform before:duration-300 before:ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:before:transition-none",
    "hover:before:origin-right hover:before:scale-x-100",
    className,
  );
  const arrow = (
    <ArrowUpRightGlyph className="ml-[0.3em] mt-[0em] size-[0.55em] translate-y-1 opacity-0 transition-all duration-300 [motion-reduce:transition-none] group-hover:translate-y-0 group-hover:opacity-100 motion-reduce:transition-none" />
  );

  if (isExternal) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClick}
        title={title}
        className={sharedClass}
      >
        {children}
        {arrow}
      </a>
    );
  }

  return (
    <Link href={href} onClick={onClick} title={title} className={sharedClass}>
      {children}
      {arrow}
    </Link>
  );
};

/**
 * Link003 — Center-outward gradient underline sweep + arrow reveal
 */
const Link003 = ({
  children,
  href,
  className,
  onClick,
  title,
}: SkiperLinkProps) => {
  const isExternal = /^https?:\/\//i.test(href) || href.startsWith("mailto:");
  const sharedClass = cn(
    "group relative inline-flex items-center",
    "before:pointer-events-none before:absolute before:bottom-0 before:left-0 before:h-[1.5px] before:w-full before:bg-[image:var(--z-grad-primary,linear-gradient(90deg,#ff3b42,#d71921,#9e0e14))] before:content-['']",
    "before:origin-center before:scale-x-0 before:transition-transform before:duration-300 before:ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:before:transition-none",
    "hover:before:scale-x-100",
    className,
  );
  const arrow = (
    <ArrowUpRightGlyph className="ml-[0.3em] mt-[0em] size-[0.55em] translate-y-1 opacity-0 transition-all duration-300 [motion-reduce:transition-none] group-hover:translate-y-0 group-hover:opacity-100 motion-reduce:transition-none" />
  );

  if (isExternal) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClick}
        title={title}
        className={sharedClass}
      >
        {children}
        {arrow}
      </a>
    );
  }

  return (
    <Link href={href} onClick={onClick} title={title} className={sharedClass}>
      {children}
      {arrow}
    </Link>
  );
};

/**
 * Link004 — Bottom-to-full height fill + rotating arrow reveal
 */
const Link004 = ({
  children,
  href,
  className,
  onClick,
  title,
}: SkiperLinkProps) => {
  const isExternal = /^https?:\/\//i.test(href) || href.startsWith("mailto:");
  const sharedClass = cn(
    "group relative inline-flex items-center rounded-md px-2 py-0.5 transition-colors duration-300 hover:text-white",
    "before:pointer-events-none before:absolute before:bottom-0 before:left-0 before:z-0 before:h-0 before:w-full before:rounded-md before:bg-[image:var(--z-grad-primary,linear-gradient(135deg,#ff3b42,#d71921))] before:content-['']",
    "before:origin-bottom before:transition-all before:duration-300 before:ease-[cubic-bezier(0.4,0,0.2,1)] hover:before:h-full motion-reduce:before:transition-none",
    className,
  );
  const inner = (
    <>
      <span className="relative z-10">{children}</span>
      <ArrowUpRightGlyph className="relative z-10 ml-[0.45em] mt-[0em] size-[0.55em] translate-y-1 opacity-0 transition-all duration-300 [motion-reduce:transition-none] group-hover:translate-y-0 group-hover:rotate-45 group-hover:opacity-100 motion-reduce:transition-none" />
    </>
  );

  if (isExternal) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClick}
        title={title}
        className={sharedClass}
      >
        {inner}
      </a>
    );
  }

  return (
    <Link href={href} onClick={onClick} title={title} className={sharedClass}>
      {inner}
    </Link>
  );
};

/**
 * Link005 — Left-to-right full highlight sweep + sliding arrow reveal
 */
const Link005 = ({
  children,
  href,
  className,
  onClick,
  title,
}: SkiperLinkProps) => {
  const isExternal = /^https?:\/\//i.test(href) || href.startsWith("mailto:");
  const sharedClass = cn(
    "group relative inline-flex items-center rounded-md px-2 py-0.5 transition-colors duration-300 hover:text-white",
    "before:pointer-events-none before:absolute before:inset-0 before:z-0 before:h-full before:w-full before:origin-left before:scale-x-0 before:rounded-md before:bg-[image:var(--z-grad-primary,linear-gradient(135deg,#ff3b42,#d71921))] before:content-['']",
    "before:transition-transform before:duration-300 before:ease-[cubic-bezier(0.4,0,0.2,1)] hover:before:scale-x-100 motion-reduce:before:transition-none",
    className,
  );
  const inner = (
    <>
      <span className="relative z-10">{children}</span>
      <ArrowUpRightGlyph className="relative z-10 ml-[0.45em] mt-[0em] size-[0.55em] -translate-x-1 rotate-45 opacity-0 transition-all duration-300 [motion-reduce:transition-none] group-hover:translate-x-0 group-hover:opacity-100 motion-reduce:transition-none" />
    </>
  );

  if (isExternal) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClick}
        title={title}
        className={sharedClass}
      >
        {inner}
      </a>
    );
  }

  return (
    <Link href={href} onClick={onClick} title={title} className={sharedClass}>
      {inner}
    </Link>
  );
};

/**
 * Skiper 40 Animated Link — React
 * Inspired by and adapted from https://cursor.com/?from=home
 * Author: @gurvinder-singh02
 * Website: https://gxuri.me
 */
