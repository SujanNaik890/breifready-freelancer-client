import React from "react";
import { createRoot } from "react-dom/client";
import Portal from "../app/portal";
import "../app/globals.css";
const MeetingTest = React.lazy(() => import("../app/meeting-test-panel"));
const role = { "/client": "Client", "/freelancer": "Freelancer" }[
  location.pathname
];
createRoot(document.getElementById("root")).render(
  location.pathname === "/meeting-test" ? (
    <React.Suspense fallback={<p>Loading meeting check…</p>}>
      <MeetingTest local />
    </React.Suspense>
  ) : (
    <Portal local role={role} />
  ),
);
