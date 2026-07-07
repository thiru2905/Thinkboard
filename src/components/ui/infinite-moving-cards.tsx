"use client";
import { useEffect, useRef, useState } from "react";

export const InfiniteMovingCards = ({
  items,
  direction = "left",
  speed = "slow",
  pauseOnHover = true,
  className = "",
}: {
  items: {
    quote: string;
    name: string;
    handle: string;
    title: string;
  }[];
  direction?: "left" | "right";
  speed?: "fast" | "normal" | "slow";
  pauseOnHover?: boolean;
  className?: string;
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLUListElement>(null);
  const [start, setStart] = useState(false);

  useEffect(() => {
    if (!containerRef.current || !scrollerRef.current) return;
    const scrollerContent = Array.from(scrollerRef.current.children);
    scrollerContent.forEach((item) => {
      const dup = item.cloneNode(true);
      scrollerRef.current!.appendChild(dup);
    });
    containerRef.current.style.setProperty(
      "--animation-direction",
      direction === "left" ? "forwards" : "reverse",
    );
    containerRef.current.style.setProperty(
      "--animation-duration",
      speed === "fast" ? "30s" : speed === "normal" ? "50s" : "80s",
    );
    setStart(true);
  }, [direction, speed]);

  return (
    <div
      ref={containerRef}
      className={`scroller relative z-20 max-w-7xl overflow-hidden [mask-image:linear-gradient(to_right,transparent,white_20%,white_80%,transparent)] ${className}`}
    >
      <ul
        ref={scrollerRef}
        className={`flex w-max min-w-full shrink-0 flex-nowrap gap-5 py-4 ${
          start ? "animate-scroll" : ""
        } ${pauseOnHover ? "hover:[animation-play-state:paused]" : ""}`}
      >
        {items.map((item, idx) => (
          <li
            key={idx}
            className="relative w-[360px] max-w-full shrink-0 rounded-2xl border border-border bg-surface px-6 py-5 shadow-sm md:w-[420px]"
          >
            <blockquote className="text-[14px] leading-relaxed text-foreground">
              {item.quote}
            </blockquote>
            <div className="mt-4 flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-[13px] font-semibold text-primary-foreground">
                {item.name.charAt(0)}
              </div>
              <div className="text-[12px] leading-tight">
                <div className="font-semibold text-foreground">{item.name}</div>
                <div className="text-[var(--text-tertiary)]">
                  {item.handle} · {item.title}
                </div>
              </div>
              <svg
                className="ml-auto h-4 w-4 text-[color:var(--info)]"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden
              >
                <path d="M18.244 2H21.5l-7.5 8.57L23 22h-6.813l-5.34-6.98L4.75 22H1.492l8.023-9.166L1 2h6.914l4.83 6.383L18.244 2Zm-1.194 18h1.888L7.05 4H5.024l12.026 16Z" />
              </svg>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};
