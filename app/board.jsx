"use client";
import React, { useState, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Analyzer, Translated, CopyBar, Select } from "./practice";
import Team from "./team";
export default function Board({ role, local, guest }) {
  const { t, i18n } = useTranslation();
  const [prefs, set] = useState({
    ui: "en",
    speak: "en",
    read: "en",
    audio: "en",
    auto: true,
  });
  const [toast, flash] = useState("");
  const timer = useRef();
  const notify = (s) => {
    flash(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => flash(""), 5200);
  };
  const preference = (v) => {
    set(v);
    i18n.changeLanguage(v.ui);
    document.documentElement.lang = v.ui;
  };
  const ctx = { role, t, notify, l: prefs.ui, prefs };
  return (
    <div className="br-board br-container">
      {guest ? (
        <Analyzer guest ps={[]} {...ctx} />
      ) : (
        <Team
          {...{ ctx, local, Analyzer, Translated, CopyBar, Select, preference }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
