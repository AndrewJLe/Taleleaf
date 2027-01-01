"use client";

import { useId, useState } from "react";
import { useAccount } from "@/lib/account";
import { useConnection } from "@/lib/ai/connection";
import { useWhere } from "@/lib/home-screen";
import { showBackup } from "@/lib/show-backup";
import { openAccount, SyncStatus } from "./AccountSettings";
import { openAiSettings } from "./AiSettings";
import { HomeScreenHelp } from "./HomeScreenHelp";

/** The cog and its panel. How things look is beside it, in LooksMenu, and how a book's text looks is in ReadingSettings. */
export function SettingsMenu() {
  const id = useId();
  const ai = useConnection();
  const account = useAccount();
  const inSafari = useWhere() === "safari";
  const [adding, setAdding] = useState(false);

  return (
    <>
      <button type="button" popoverTarget={id} aria-label="Settings" className="btn-quiet w-11 shrink-0 px-0">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
          aria-hidden
        >
          <circle cx="12" cy="12" r="3.2" />
          <path
            d="M10.3 2.8h3.4l.5 2.7 1.9.8 2.3-1.6 2.4 2.4-1.6 2.3.8 1.9 2.7.5v3.4l-2.7.5-.8 1.9 1.6 2.3-2.4 2.4-2.3-1.6-1.9.8-.5 2.7h-3.4l-.5-2.7-1.9-.8-2.3 1.6-2.4-2.4 1.6-2.3-.8-1.9-2.7-.5v-3.4l2.7-.5.8-1.9-1.6-2.3 2.4-2.4 2.3 1.6 1.9-.8z"
            transform="translate(1.1 1.1) scale(.91)"
          />
        </svg>
      </button>
      <div
        id={id}
        popover="auto"
        className="fixed inset-auto top-16 right-4 m-0 max-h-[calc(100dvh-5rem)] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-line bg-panel p-5 text-ink shadow-xl sm:right-6"
      >
        <h2 className="mb-3 text-lg font-semibold">Settings</h2>
        <div className="flex items-center justify-between gap-3">
          <span>
            <span className="block font-semibold">AI</span>
            <span className="text-sm text-muted">{ai ? `${ai.name} is connected` : "Not connected"}</span>
          </span>
          <button
            type="button"
            popoverTarget={id}
            popoverTargetAction="hide"
            className="btn-plain px-4"
            onClick={openAiSettings}
          >
            {ai ? "Change" : "Connect"}
          </button>
        </div>

        {account.status !== "off" && (
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
            <span className="min-w-0">
              <span className="block font-semibold">Account</span>
              <span className="block truncate text-sm text-muted">
                {account.status === "in" ? <SyncStatus account={account} /> : "Not signed in"}
              </span>
            </span>
            <button
              type="button"
              popoverTarget={id}
              popoverTargetAction="hide"
              className="btn-plain shrink-0 px-4"
              onClick={openAccount}
            >
              {account.status === "in" ? "Manage" : "Sign in"}
            </button>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
          <span className="min-w-0">
            <span className="block font-semibold">Backup</span>
            <span className="block text-sm text-muted">Your library in one file</span>
          </span>
          <button
            type="button"
            popoverTarget={id}
            popoverTargetAction="hide"
            className="btn-plain shrink-0 px-4"
            onClick={() => showBackup()}
          >
            Open
          </button>
        </div>

        {inSafari && (
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
            <span className="min-w-0">
              <span className="block font-semibold">Home Screen</span>
              <span className="block text-sm text-muted">Read without Safari’s bars</span>
            </span>
            <button
              type="button"
              popoverTarget={id}
              popoverTargetAction="hide"
              className="btn-plain shrink-0 px-4"
              onClick={() => setAdding(true)}
            >
              Add
            </button>
          </div>
        )}
      </div>
      {adding && <HomeScreenHelp onClose={() => setAdding(false)} />}
    </>
  );
}
