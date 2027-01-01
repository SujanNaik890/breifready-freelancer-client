"use client";
import React, { useState } from "react";
import { Sparkles } from "lucide-react";
export default function Model({ task, text, target, onEvidence }) {
  const [answer, set] = useState(null),
    [busy, wait] = useState(false);
  if (typeof window === "undefined" || !window.briefReadyLocalModel)
    return null;
  const key = JSON.stringify([text, target]);
  const data = answer?.key === key ? answer.out : null;
  const label = {
    translate: "Translate locally",
    summary: "Summarize notes",
    brief: "Check evidence with AI",
  }[task];
  async function request() {
    if (
      !confirm(
        "Send just this text to the configured model on this computer? The local model service can read it. Verify its output before using it.",
      )
    )
      return;
    wait(true);
    try {
      const result = await fetch("/model", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, target, task, consent: true }),
      });
      const out = await result.json();
      set({ key, out });
    } catch {
      set({ key, out: { error: "Model unavailable. Use the original." } });
    } finally {
      wait(false);
    }
  }
  return (
    <div>
      <button className="link" type="button" disabled={busy} onClick={request}>
        <Sparkles />
        {busy ? "Checking…" : label}
      </button>
      {data && (
        <div className="pre">
          <small>
            {data.error || "Local AI suggestion · Review against the original"}
          </small>
          {data.text}
          {data.items?.length === 0 && (
            <small>No additional evidence found.</small>
          )}
          {data.items?.map((x, i) => (
            <blockquote key={i}>
              <strong>{x.category}</strong> · {x.offset + 1}–
              {x.offset + x.quote.length}
              <p>{x.quote}</p>
              <button
                className="link"
                type="button"
                onClick={() => onEvidence(x)}
              >
                Use as unconfirmed evidence
              </button>
            </blockquote>
          ))}
        </div>
      )}
    </div>
  );
}
