import type { Metadata } from "next";
import Link from "next/link";

const VIDEO_URL =
  "https://github.com/cristiancsc34/cloakroute-bnb/releases/download/v1.0.0-demo/cloakroute-bnb-pitch.mp4";
const RELEASE_URL =
  "https://github.com/cristiancsc34/cloakroute-bnb/releases/tag/v1.0.0-demo";

export const metadata: Metadata = {
  title: "Pitch Video | CloakRoute BNB",
  description:
    "Watch the CloakRoute BNB pitch video demonstrating Nym mixnet privacy routing, anti-bypass IP guard, and automated Routing Report on BSC Testnet.",
};

export default function DemoPage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 px-6 py-10">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
              BNB Chain Privacy Hackathon | Nym Track
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
              CloakRoute BNB Pitch Video
            </h1>
          </div>
          <Link
            href="/"
            className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-amber-400/60 hover:text-white"
          >
            Open Live Dashboard
          </Link>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-800 bg-black shadow-2xl">
          <video
            controls
            preload="metadata"
            playsInline
            className="aspect-video w-full"
          >
            <source src={VIDEO_URL} type="video/mp4" />
            Your browser does not support HTML5 video playback.
          </video>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-sm text-slate-300">
          <p>
            End-to-end walkthrough of Nym mixnet routing, clearnet anti-bypass enforcement, and live BSC Testnet RPC flows.
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href={VIDEO_URL}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg bg-amber-400 px-3.5 py-1.5 font-semibold text-slate-950 transition hover:bg-amber-300"
            >
              Direct MP4
            </a>
            <a
              href={RELEASE_URL}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-slate-700 px-3.5 py-1.5 font-medium text-slate-200 transition hover:border-slate-500"
            >
              GitHub Release
            </a>
          </div>
        </div>
      </div>
    </main>
  );
}
